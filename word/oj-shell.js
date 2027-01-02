/* Opus Juris Word: what stands around the pane's screens (window.OJShell).
 *
 * The signed-out screen and Sign in; the balance in the bar, in dollars and
 * tokens together; the low-balance warning; a refused call's plain message
 * with Buy tokens; the "working" line of an AI call with Stop waiting, and
 * what the call cost after it; the account screen with Sign out; the person's
 * computers (also when a third is refused); who shares their tokens; usage.
 */
(function () {
  "use strict";

  var hooks = { enter: function () {}, leave: function () {} };
  var started = false;
  function OJ() { return window.OJ; }
  function pane() { return window.OJPane || {}; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function when(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try { return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (_) { return d.toDateString(); }
  }
  function say(e) { return (e && e.message) ? e.message : String(e || OJ().WORDS.failed); }

  // ── Buy tokens ────────────────────────────────────────────────────────────
  // Only the holder of a balance buys; someone using another person's balance is told to ask them (the server's words).
  function mayBuy() { var b = OJ().balance(); return !(b && b.role === "member"); }
  function buyHtml(e) {
    if (!e || (e.code !== "balance" && e.code !== "cap") || !mayBuy()) return "";
    return '<button class="btn sm primary oj-buy" type="button" data-buy="' + esc(OJ().buyUrl(e)) + '">Buy tokens</button>';
  }
  // A refused call where its result would be: the server's own message, and Buy tokens when it is about money.
  function refusalHtml(e) {
    return '<div class="oj-refusal"><div class="err-line">' + esc(say(e)) + "</div>" + buyHtml(e) + "</div>";
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest(".oj-buy") : null;
    if (!b) return;
    ev.preventDefault();
    var url = b.getAttribute("data-buy") || OJ().buyUrl();
    if (url.indexOf(OJ().config.site + "/") !== 0) url = OJ().buyUrl();
    OJ().openBrowser(url);
  });

  // ── the bar: the balance, the notice under it ─────────────────────────────
  function paintBalance() {
    var b = $("ojBalance"), mk = $("ojMarks");
    if (mk) mk.hidden = !OJ().signedIn();
    if (!b) return;
    var bal = OJ().signedIn() ? OJ().balance() : null;
    b.hidden = !bal;
    if (!bal) { paintNotice(); return; }
    b.innerHTML = OJ().coin + '<span class="oj-balance-n">' + esc(OJ().balanceTokens()) + "</span>";
    b.setAttribute("data-tooltip", "Your balance: " + OJ().balanceText() + ". Open your account");
    b.className = "oj-balance" + (bal.out ? " out" : bal.low ? " low" : "");
    paintNotice();
  }
  function paintNotice() {
    var n = $("ojNotice");
    if (!n) return;
    var bal = OJ().signedIn() ? OJ().balance() : null, block = OJ().signedIn() ? OJ().blocked() : null;
    if (block) {
      n.hidden = false; n.className = "oj-notice stop";
      n.innerHTML = '<span class="oj-notice-t">' + esc(block.message) + "</span>" + buyHtml(block);
    } else if (bal && bal.low) {
      n.hidden = false; n.className = "oj-notice low";
      n.innerHTML = '<span class="oj-notice-t">Your balance is low: ' + esc(OJ().balanceText()) + ".</span>" + buyHtml({ code: "balance" });
    } else { n.hidden = true; n.innerHTML = ""; }
  }

  // ── an AI call: working, a way to stop waiting, then what it cost ─────────
  var WORK = { "analyze": "Reviewing", "memo-analyze": "Reviewing the document", "apply-case": "Working the authority in", "ai-revise": "Writing",
               "brief-ready": "Making it brief ready", "ask": "Answering", "edit-chat": "Answering", "proofread": "Proofreading", "detect-redactions": "Looking for what to redact" };
  var working = 0, costTimer = null;
  function paintWorking(w) {
    var box = $("ojWorking");
    if (!box) return;
    if (w.on) {
      working++;
      clearTimeout(costTimer);
      box.hidden = false; box.className = "oj-working on";
      box.innerHTML = '<span class="oj-working-dots"><span></span><span></span><span></span></span><span class="oj-working-t">' + esc(WORK[w.kind] || "Working") +
        '...</span><button id="ojStop" class="linkbtn" type="button">Stop waiting</button>';
      var stop = $("ojStop");
      if (stop) stop.addEventListener("click", function () { try { w.stop(); } catch (_) {} });
    } else {
      working = Math.max(0, working - 1);
      if (!working && box.className.indexOf("cost") < 0) { box.hidden = true; box.innerHTML = ""; }
    }
  }
  function paintCost(c) {
    var box = $("ojWorking");
    if (!box || !c || !c.cost || !(Number(c.cost.tokens) > 0)) return;
    if (working > 1) return;
    box.hidden = false; box.className = "oj-working cost";
    box.innerHTML = '<span class="oj-cost">This cost ' + esc(OJ().money(c.cost.usd, c.cost.tokens)) + ".</span>";
    clearTimeout(costTimer);
    costTimer = setTimeout(function () { if (box.className.indexOf("cost") >= 0) { box.hidden = true; box.innerHTML = ""; box.className = "oj-working"; } }, 7000);
  }

  // ── outside the pane's screens: signed out, opening, the two-computer refusal ──
  function gate(html) {
    var p = $("panel");
    if (!p) return null;
    p.hidden = false;
    p.innerHTML = '<div class="oj-gate">' + html + "</div>";
    var s = $("status"); if (s) { s.hidden = true; s.textContent = ""; }
    return p;
  }
  function signedOut(note) {
    paintBalance();
    gate('<h1 class="oj-gate-h">Opus Juris Word</h1>' +
      '<p class="oj-gate-p">Check citations, read opinions, statutes and court rules, and use the assistant, in this document.</p>' +
      (note ? '<p class="oj-gate-note">' + esc(note) + "</p>" : "") +
      '<button id="ojSignIn" class="btn primary block" type="button">Sign in</button>' +
      '<div id="ojGateFlash" class="flash"></div>' +
      '<p class="oj-gate-foot">No account yet? <a id="ojJoin" href="#" role="button">Sign up on the Opus Juris accounts site</a></p>' +
      '<p class="oj-gate-foot">First time here? <a id="ojGateHelp" href="#" role="button">Open the tutorial</a></p>');
    var btn = $("ojSignIn");
    if (btn) btn.addEventListener("click", function () {
      btn.disabled = true; btn.textContent = "Waiting for sign-in...";
      OJ().signIn().then(entered, function (e) {
        if (e && e.code === "machines") { machinesFull(e); return; }
        if (e && e.code === "refused") { refusedIn(e); return; }
        btn.disabled = false; btn.textContent = "Sign in";
        var f = $("ojGateFlash");
        if (f) { f.textContent = (e && e.code === "stopped") ? "" : say(e); f.className = "flash err"; }
      });
    });
    var join = $("ojJoin");
    if (join) join.addEventListener("click", function (ev) { ev.preventDefault(); OJ().openBrowser(OJ().config.site + "/join/"); });
    var gh = $("ojGateHelp");
    if (gh) gh.addEventListener("click", function (ev) { ev.preventDefault(); OJ().openBrowser(tutorialUrl("start")); });
  }
  function opening() { gate('<h1 class="oj-gate-h">Opus Juris Word</h1><p class="oj-gate-p">Opening...</p>'); }
  function entered() { paintBalance(); return hooks.enter(); }
  // Signed in, but this account may not use the add-in (the server says why).
  function refusedIn(e) {
    gate('<h1 class="oj-gate-h">Opus Juris Word</h1><p class="oj-gate-note">' + esc(say(e)) + "</p>" +
      '<button id="ojAccountSite" class="btn primary block" type="button">Open the accounts site</button>' +
      '<button id="ojOut" class="btn secondary block" type="button">Sign out</button>');
    $("ojAccountSite").addEventListener("click", function () { OJ().openBrowser(OJ().config.site + "/member/"); });
    $("ojOut").addEventListener("click", function () { OJ().signOut(); });
  }
  function offline(e) {
    gate('<h1 class="oj-gate-h">Opus Juris Word</h1><p class="oj-gate-note">' + esc(say(e)) + "</p>" +
      '<button id="ojRetry" class="btn primary block" type="button">Try again</button>' +
      '<button id="ojOut" class="btn secondary block" type="button">Sign out</button>');
    $("ojRetry").addEventListener("click", open);
    $("ojOut").addEventListener("click", function () { OJ().signOut(); });
  }

  // ── the person's computers ────────────────────────────────────────────────
  function machineRowHtml(m, mine) {
    var bits = [m.platform, m.first_used ? "since " + when(m.first_used) : "", m.last_used ? "last used " + when(m.last_used) : ""].filter(Boolean).join(" · ");
    return '<div class="oj-row" data-machine="' + esc(m.machine) + '">' +
      '<div class="oj-row-main"><div class="oj-row-t">' + esc(m.name || "Computer") + (mine ? ' <span class="oj-tag">This computer</span>' : "") + "</div>" +
      '<div class="oj-row-s">' + esc(bits) + "</div></div>" +
      '<button class="btn sm secondary oj-machine-x" type="button" data-machine="' + esc(m.machine) + '">Remove</button></div>';
  }
  function machinesHtml(list) {
    var mine = OJ().machineId();
    return list.length ? list.map(function (m) { return machineRowHtml(m, m.machine === mine); }).join("") : '<div class="muted">No computer is registered.</div>';
  }
  // A third computer was refused at sign-in: the person's computers, each with Remove, so they can free one here.
  function machinesFull(e) {
    var p = gate('<h1 class="oj-gate-h">Two computers are already registered</h1>' +
      '<p class="oj-gate-note">' + esc(say(e)) + "</p>" +
      '<p class="oj-gate-p">Remove one below to use Opus Juris Word on this computer.</p>' +
      '<div id="ojMachines" class="oj-list"><div class="muted">Reading your computers...</div></div>' +
      '<div id="ojGateFlash" class="flash"></div>' +
      '<button id="ojOut" class="btn secondary block" type="button">Sign out</button>');
    $("ojOut").addEventListener("click", function () { OJ().signOut(); });
    var box = $("ojMachines");
    function draw(list) {
      box.innerHTML = machinesHtml(list);
      var xs = box.querySelectorAll(".oj-machine-x");
      for (var i = 0; i < xs.length; i++) xs[i].addEventListener("click", function () {
        var b = this; b.disabled = true; b.textContent = "Removing...";
        OJ().call("machine/remove", { remove: b.getAttribute("data-machine") })
          .then(function () { return OJ().afterSignIn(); })
          .then(entered, function (err) {
            if (err && err.code === "machines") { machinesFull(err); return; }
            var f = $("ojGateFlash"); if (f) { f.textContent = say(err); f.className = "flash err"; }
            b.disabled = false; b.textContent = "Remove";
          });
      });
    }
    OJ().call("machines", {}).then(function (r) { draw(r.machines || []); }, function (err) { box.innerHTML = '<div class="err-line">' + esc(say(err)) + "</div>"; });
    return p;
  }

  // ── the account screens (drawn in the pane's own screen router) ───────────
  function goAccount() { pane().showScreen("account"); return true; }
  function head(text) { return '<div class="card-title-row"><span class="card-title sec-title">' + esc(text) + "</span></div>"; }

  function accountHtml() {
    var me = OJ().me() || {}, bal = OJ().balance(), sp = me.spending || {};
    var per = { day: "today", month: "this month", all: "in all" }[sp.period] || "";
    return '<div class="card">' + head("Signed in") +
        '<div class="oj-kv"><div class="oj-row-t">' + esc(me.name || me.email || "") + "</div>" + (me.name ? '<div class="oj-row-s">' + esc(me.email || "") + "</div>" : "") + "</div>" +
      "</div>" +
      '<div class="card">' + head("Balance") +
        '<div id="ojAcctBalance" class="oj-big">' + esc(bal ? OJ().balanceText() : "No balance yet") + "</div>" +
        (bal && bal.role === "member" && bal.holder ? '<div class="oj-row-s">You use the balance of ' + esc(bal.holder) + ".</div>" : "") +
        (bal && bal.low && !bal.out ? '<div class="oj-row-s oj-warn">Your balance is low.</div>' : "") +
        (sp.limit_usd != null ? '<div class="oj-row-s">Spent ' + esc(per) + ": " + esc(OJ().money(sp.spent_usd, sp.spent_tokens)) + " of " + esc(OJ().dollars(sp.limit_usd)) + ".</div>" : "") +
        (mayBuy() ? '<div class="priv-actions"><button class="btn sm primary oj-buy" type="button" data-buy="' + esc(OJ().buyUrl()) + '">Buy tokens</button></div>' : "") +
      "</div>" +
      '<div class="card oj-menu">' +
        (bal && bal.role === "holder" ? '<button class="oj-menu-row" type="button" data-go="sharing">Who shares my tokens</button>' : "") +
        '<button class="oj-menu-row" type="button" data-go="usage">Usage</button>' +
        '<button class="oj-menu-row" type="button" data-go="machines">My computers</button>' +
        '<button class="oj-menu-row" type="button" data-go="help">Help and tutorials</button>' +
      "</div>" +
      pricesHtml(me.prices) +
      '<div class="card"><button id="ojSignOut" class="btn secondary block" type="button">Sign out</button></div>';
  }
  var KINDS = { validate: "Citation validation", search_opinions: "Opinion search", search_statutes: "Statute or rule search", read_opinion: "Opening an opinion",
                read_section: "Opening a statute or rule", citing: "Citing decisions", tree: "Browsing the library", quotations: "Quotation check", toa: "Table of authorities",
                shortform: "Short form", format: "Citation format check",
                "analyze": "Analysis", "memo-analyze": "Document analysis", "apply-case": "Applying an authority", "ai-revise": "AI revise", "brief-ready": "Brief ready",
                "ask": "Send to AI", "edit-chat": "Assistant", "proofread": "Proofread", "detect-redactions": "Find redactions" };
  function kindWords(k) { return KINDS[k] || KINDS[String(k).replace(/^ai[:\/_-]/, "")] || String(k); }
  // What costs nothing, each thing named once. Short form and the citation format check run in the pane itself, so
  // they are free whether or not the server's price list has a row for them: when it has (as it does now), that row
  // names them; when it has not, they are added here. (Before, the list's own rows came out as the raw names
  // "shortform" and "format", and the two were then named a second time in words.)
  function freeWords(prices, free) {
    var words = free.map(kindWords);
    ["shortform", "format"].forEach(function (k) { if (!prices[k]) words.push(KINDS[k]); });
    return words;
  }
  function pricesHtml(prices) {
    var keys = Object.keys(prices || {});
    if (!keys.length) return "";
    var paid = keys.filter(function (k) { return Number(prices[k].tokens) > 0; }), free = keys.filter(function (k) { return !(Number(prices[k].tokens) > 0); });
    return '<div class="card">' + head("Prices") +
      paid.map(function (k) { return '<div class="oj-line"><span>' + esc(kindWords(k)) + "</span><span>" + esc(OJ().money(prices[k].usd, prices[k].tokens)) + "</span></div>"; }).join("") +
      '<div class="oj-line"><span>The assistant and analysis</span><span>by use, shown after each</span></div>' +
      '<div class="oj-row-s">Free: ' + esc(freeWords(prices, free).join(", ").toLowerCase()) + ".</div>" +
      "</div>";
  }
  function wireAccount(again) {
    var rows = document.querySelectorAll(".oj-menu-row[data-go]");
    for (var i = 0; i < rows.length; i++) rows[i].addEventListener("click", function () { pane().showScreen(this.getAttribute("data-go")); });
    var out = $("ojSignOut"); if (out) out.addEventListener("click", function () { OJ().signOut(); });
    if (again === true) return;
    // the figures are read again each time the screen opens (free), and the screen drawn once more with them
    OJ().whoami().then(function () {
      var s = $("screen");
      if (s && pane().current && pane().current() === "account") { s.innerHTML = accountHtml(); wireAccount(true); }
    }, function () {});
  }

  // Help (the owner, 2027-01-01: "mcp and standalone word plugin have online interactive tutorials in their help section use these",
  // "in word tutorial a click takes them to the tutorial in the default browser"). The chapters are the Word manual's own, by their
  // addresses on the accounts site (manuals/word.js there); a click opens that chapter in the person's browser, never in the pane.
  var TUTORIALS = [["start", "Start in Microsoft Word", "Install the add-in, sign in and find the tools."],
                   ["draft", "Draft and revise", "Rewrites, reviewing changes, spelling and analysis."],
                   ["citations", "Citations and authorities", "Validation, format, short forms, quotations and the table of authorities."],
                   ["research", "Research in the pane", "Decisions, statutes and rules, the library and bookmarks."],
                   ["privacy", "Prepare a sharing copy", "Redaction, document properties and finishing revisions."],
                   ["account", "Account, usage and computers", "Balance, usage, sharing tokens and changing computers."]];
  function tutorialUrl(chapter) { return OJ().config.site + "/manuals/#word" + (chapter ? "/" + chapter : ""); }
  function helpHtml() {
    return '<div class="card">' + head("Tutorials") +
        '<div class="oj-row-s">Step by step, with a picture of every screen. Each one opens in your browser.</div>' +
      "</div>" +
      '<div class="card oj-menu">' +
        TUTORIALS.map(function (t) { return '<button class="oj-menu-row oj-tut" type="button" data-tut="' + esc(t[0]) + '"><span class="oj-row-t">' + esc(t[1]) + '</span><span class="oj-row-s">' + esc(t[2]) + "</span></button>"; }).join("") +
        '<button class="oj-menu-row oj-tut" type="button" data-tut=""><span class="oj-row-t">All tutorials</span></button>' +
      "</div>" +
      '<div class="card"><div class="oj-row-s">Questions? Write to <b>info@opusjuris.com</b></div></div>';
  }
  function wireHelp() {
    var rows = document.querySelectorAll(".oj-tut");
    for (var i = 0; i < rows.length; i++) rows[i].addEventListener("click", function () { OJ().openBrowser(tutorialUrl(this.getAttribute("data-tut"))); });
  }

  function machinesScreenHtml() { return '<div class="card">' + head("My computers") +
    '<div class="oj-row-s">Opus Juris Word can be used on two computers. Remove one to use another.</div>' +
    '<div id="ojMachines" class="oj-list"><div class="muted">Reading your computers...</div></div><div id="ojMachFlash" class="flash"></div></div>'; }
  function wireMachines() {
    var box = $("ojMachines");
    function draw(list) {
      if (!$("ojMachines")) return;
      box.innerHTML = machinesHtml(list);
      var xs = box.querySelectorAll(".oj-machine-x");
      for (var i = 0; i < xs.length; i++) xs[i].addEventListener("click", function () {
        var b = this, id = b.getAttribute("data-machine");
        b.disabled = true;
        OJ().call("machine/remove", { remove: id }).then(function (r) {
          // this computer removed: its sign-in is of no use here any more
          if (id === OJ().machineId()) { OJ().signOut(); return; }
          draw(r.machines || []);
        }, function (e) { b.disabled = false; pane().flashEl($("ojMachFlash"), say(e), true); });
      });
    }
    OJ().call("machines", {}).then(function (r) { draw(r.machines || []); }, function (e) { if ($("ojMachines")) box.innerHTML = '<div class="err-line">' + esc(say(e)) + "</div>"; });
  }

  function usedWords(p) { return OJ().money(p.used_usd, p.used_tokens) + ", " + (p.calls || 0) + (p.calls === 1 ? " call" : " calls"); }
  // what the holder allotted a person, and what is left of it (set on the account page; nothing when there is none)
  function allotWords(p) {
    if (!p || p.allot_tokens == null || !isFinite(Number(p.allot_tokens))) return "";
    return "allotted " + OJ().tokenWords(p.allot_tokens) + (p.allot_left_tokens != null ? ", " + OJ().tokenWords(p.allot_left_tokens) + " left" : "");
  }
  function sharingHtml() {
    return '<div class="card">' + head("Who shares my tokens") +
      '<div class="oj-row-s">Each person signs in with their own account. What they use is paid from your balance, and shown here. To allot a person a number of tokens, open your account page.</div>' +
      '<div class="row oj-invite"><input id="ojInviteEmail" class="input" type="email" placeholder="Email address" autocomplete="off" />' +
      '<button id="ojInviteBtn" class="btn sm primary" type="button">Invite</button></div>' +
      '<div id="ojShareFlash" class="flash"></div><div id="ojShareLink"></div></div>' +
      '<div class="card">' + head("People") + '<div id="ojPeople" class="oj-list"><div class="muted">Reading...</div></div></div>' +
      '<div class="card" id="ojInvCard" hidden>' + head("Invitations not taken yet") + '<div id="ojInvites" class="oj-list"></div></div>';
  }
  function drawSharing(sh) {
    var people = $("ojPeople"), inv = $("ojInvites"), card = $("ojInvCard");
    if (!people) return;
    sh = sh || { people: [], invitations: [] };
    people.innerHTML = (sh.people || []).map(function (p) {
      return '<div class="oj-row"><div class="oj-row-main"><div class="oj-row-t">' + esc(p.name || p.email || "") +
        (p.holder ? ' <span class="oj-tag">You</span>' : p.removed ? ' <span class="oj-tag">Removed</span>' : "") + "</div>" +
        '<div class="oj-row-s">' + esc([p.name ? p.email : "", usedWords(p), allotWords(p), p.last_used ? "last used " + when(p.last_used) : ""].filter(Boolean).join(" · ")) + "</div></div>" +
        (!p.holder && !p.removed ? '<button class="btn sm secondary oj-person-x" type="button" data-id="' + esc(p.member_id) + '">Remove</button>' : "") + "</div>";
    }).join("") || '<div class="muted">Nobody yet.</div>';
    var list = sh.invitations || [];
    if (card) card.hidden = !list.length;
    if (inv) inv.innerHTML = list.map(function (i) {
      return '<div class="oj-row"><div class="oj-row-main"><div class="oj-row-t">' + esc(i.email) + "</div>" +
        '<div class="oj-row-s">' + esc((i.mail_sent ? "Emailed" : "Not emailed") + (i.expires ? " · open until " + when(i.expires) : "") + (allotWords(i) ? " · " + allotWords(i) : "")) + "</div></div>" +
        '<button class="btn sm secondary oj-invite-x" type="button" data-id="' + esc(i.id) + '">Remove</button></div>';
    }).join("");
    function removeWith(body, b) {
      b.disabled = true;
      OJ().call("share/remove", body).then(function (r) { drawSharing(r.sharing); }, function (e) { b.disabled = false; pane().flashEl($("ojShareFlash"), say(e), true); });
    }
    var px = people.querySelectorAll(".oj-person-x");
    for (var a = 0; a < px.length; a++) px[a].addEventListener("click", function () { removeWith({ member_id: this.getAttribute("data-id") }, this); });
    var ix = inv ? inv.querySelectorAll(".oj-invite-x") : [];
    for (var c = 0; c < ix.length; c++) ix[c].addEventListener("click", function () { removeWith({ invitation_id: this.getAttribute("data-id") }, this); });
  }
  function wireSharing() {
    var input = $("ojInviteEmail"), btn = $("ojInviteBtn");
    function invite() {
      var email = String(input.value || "").trim();
      if (!email) { pane().flashEl($("ojShareFlash"), "Enter an email address.", true); return; }
      btn.disabled = true;
      OJ().call("share/invite", { email: email }).then(function (r) {
        btn.disabled = false; input.value = "";
        drawSharing(r.sharing);
        var box = $("ojShareLink");
        if (r.mail === "sent") { pane().flashEl($("ojShareFlash"), "Invitation emailed to " + email + ".", false); if (box) box.innerHTML = ""; return; }
        // the email did not go: the holder passes the link on themselves
        if (box) {
          box.innerHTML = '<div class="oj-row-s">' + esc(r.note || "Give the person this link yourself.") + "</div>" +
            '<div class="row"><input id="ojLinkText" class="input" type="text" readonly /><button id="ojLinkCopy" class="btn sm" type="button">Copy</button></div>';
          $("ojLinkText").value = String(r.link || "");
          $("ojLinkCopy").addEventListener("click", function () { pane().copy(String(r.link || ""), this); });
        }
      }, function (e) { btn.disabled = false; pane().flashEl($("ojShareFlash"), say(e), true); });
    }
    btn.addEventListener("click", invite);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); invite(); } });
    OJ().call("share/list", {}).then(function (r) { drawSharing(r.sharing); }, function (e) { var p = $("ojPeople"); if (p) p.innerHTML = '<div class="err-line">' + esc(say(e)) + "</div>"; });
  }

  function usageHtml() { return '<div class="card">' + head("My usage") + '<div id="ojUsage" class="oj-list"><div class="muted">Reading...</div></div></div>' +
    '<div class="card" id="ojUsagePeopleCard" hidden>' + head("People on my balance") + '<div id="ojUsagePeople" class="oj-list"></div></div>'; }
  function wireUsage() {
    OJ().call("usage", {}).then(function (r) {
      var box = $("ojUsage"); if (!box) return;
      var me = OJ().me() || {}, names = {}, mine = OJ().machineId();
      (me.machines || []).forEach(function (m) { names[m.machine] = m.name || ""; });
      var by = {}, order = [];
      (r.mine || []).forEach(function (u) { var k = u.machine || ""; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(u); });
      var sp = r.spending || {}, per = { day: "today", month: "this month", all: "in all" }[sp.period] || "";
      var html = sp.limit_usd != null ? '<div class="oj-row-s">Spent ' + esc(per) + ": " + esc(OJ().money(sp.spent_usd, sp.spent_tokens)) + " of " + esc(OJ().dollars(sp.limit_usd)) + ".</div>" : "";
      html += order.map(function (k) {
        var total = by[k].reduce(function (n, u) { return n + Number(u.used_tokens || 0); }, 0), usd = by[k].reduce(function (n, u) { return n + Number(u.used_usd || 0); }, 0);
        return '<div class="oj-group"><div class="oj-group-t">' + esc(names[k] || (k === mine ? "This computer" : k ? "Another computer" : "No computer named")) +
          (k === mine && names[k] ? ' <span class="oj-tag">This computer</span>' : "") + '<span class="oj-group-n">' + esc(OJ().money(usd, total)) + "</span></div>" +
          by[k].map(function (u) { return '<div class="oj-line"><span>' + esc(kindWords(u.kind)) + " (" + (u.calls || 0) + ")</span><span>" + esc(OJ().money(u.used_usd, u.used_tokens)) + "</span></div>"; }).join("") + "</div>";
      }).join("");
      box.innerHTML = html || '<div class="muted">Nothing used yet.</div>';
      var people = (r.sharing && r.sharing.people) || [], card = $("ojUsagePeopleCard"), list = $("ojUsagePeople");
      if (card && list && people.length > 1) {
        card.hidden = false;
        list.innerHTML = people.map(function (p) { return '<div class="oj-line"><span>' + esc(p.name || p.email || "") + (p.holder ? " (you)" : "") + "</span><span>" + esc(usedWords(p)) + "</span></div>"; }).join("");
      }
    }, function (e) { var box = $("ojUsage"); if (box) box.innerHTML = '<div class="err-line">' + esc(say(e)) + "</div>"; });
  }

  function registerScreens() {
    var S = pane().screens;
    if (!S || S.account) return;
    S.account = { title: "Account", render: accountHtml, wire: wireAccount };
    S.machines = { title: "My computers", render: machinesScreenHtml, wire: wireMachines, back: goAccount };
    S.sharing = { title: "Who shares my tokens", render: sharingHtml, wire: wireSharing, back: goAccount };
    S.usage = { title: "Usage", render: usageHtml, wire: wireUsage, back: goAccount };
    S.help = { title: "Help", render: helpHtml, wire: wireHelp, back: goAccount };
  }

  // ── start ─────────────────────────────────────────────────────────────────
  function open() {
    if (!OJ().signedIn()) { signedOut(); return Promise.resolve(); }
    opening();
    return OJ().afterSignIn().then(entered, function (e) {
      if (e && e.code === "signin") return;                 // the signed-out screen is already up (the signout event)
      if (e && e.code === "machines") { machinesFull(e); return; }
      if (e && e.code === "refused") { refusedIn(e); return; }
      offline(e);
    });
  }
  function start(h) {
    hooks.enter = (h && h.enter) || hooks.enter;
    hooks.leave = (h && h.leave) || hooks.leave;
    if (!started) {
      started = true;
      registerScreens();
      OJ().on("balance", paintBalance);
      OJ().on("block", paintNotice);
      OJ().on("working", paintWorking);
      OJ().on("cost", paintCost);
      OJ().on("signout", function (w) {
        try { hooks.leave(); } catch (_) {}
        signedOut(w && w.reason === "ended" ? "Your sign-in has ended. Sign in again." : "");
      });
      OJ().on("signin", function (w) { if (w && w.elsewhere) open(); });
      var bal = $("ojBalance");
      if (bal) bal.addEventListener("click", function () { if (OJ().signedIn() && $("screen")) pane().showScreen("account"); });
      var mk = $("ojMarks");
      if (mk) mk.addEventListener("click", function () { if (OJ().signedIn() && $("screen")) pane().showScreen("bookmarks"); });
    }
    return open();
  }

  window.OJShell = { start: start, refusalHtml: refusalHtml, buyHtml: buyHtml, wireBuy: function () {}, kindWords: kindWords,
                     paintBalance: paintBalance, tutorialUrl: tutorialUrl, _: { signedOut: signedOut, machinesFull: machinesFull, TUTORIALS: TUTORIALS } };
})();
