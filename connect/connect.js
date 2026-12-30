// A person signs in to the firm's MCP server here, sent by their MCP client:
//   /connect/#req=<the request, signed by the back end>
// The request rides after the #, so this page's server never sees it. The
// person types their own Opus Juris account (client code, email, password,
// and their authenticator code when they have one); the back end checks it
// with their firm and answers with the address that takes them back to
// their client. Nothing is kept in this browser.
// Or Continue with Google: the page leaves for Google, Google returns to the
// back end, and the back end sends the person here again with
//   /connect/#req=<the request>&g=<a signed note holding Google's answer>
// (or &g_err=1), which the page sends in place of a password.
// Continue with Microsoft is the same, with &m= and &m_err=1; an MCP member
// may use it too, in place of the emailed code.
// A sign-in asked for by Opus Juris Word (the back end says product: "word")
// goes straight to the member's form, the emailed code, with the product's
// own words; a firm's client code is not offered there.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var API = String((window.BILLING_CONFIG || {}).apiBase || "").replace(/\/+$/, "");
  var hash = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  var req = hash.get("req") || "";
  var fromGoogle = hash.get("g") || "";
  var googleFailed = hash.get("g_err") === "1";
  var googleOn = false;
  var fromMicrosoft = hash.get("m") || "";
  var microsoftFailed = hash.get("m_err") === "1";
  var microsoftOn = false;
  var forWord = false; // the sign-in is Opus Juris Word's: the member's form is the only one
  var busy = false;
  var held = null; // what was typed, kept while the code is asked for

  function show(id) {
    ["ready", "done", "none"].forEach(function (x) { $(x).classList.toggle("hidden", x !== id); });
  }
  function stop(text) {
    if (text) $("none-text").textContent = text;
    show("none");
  }
  function say(text) { $("err").textContent = text || ""; }

  function post(path, data) {
    return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }

  if (!req || !API) { stop(); return; }
  // the request stays in this page's memory, not in the address bar or the history
  try { history.replaceState(null, "", location.pathname); } catch (_e) { /* the address keeps it */ }

  post("/api/connect/info", { req: req }).then(function (j) {
    if (!j.ok) { stop(j.error || "Sign-in expired. Start again."); return; }
    $("client").textContent = j.client || "An app";
    $("returns").textContent = j.returns_to || "";
    googleOn = !!j.google;
    microsoftOn = !!j.microsoft;
    providers("firm");
    show("ready");
    if (j.product === "word") {
      forWord = true;
      $("as-firm").classList.add("hidden");
      document.querySelector("#ready h1").textContent = "Sign in to " + (j.product_name || "Opus Juris Word");
      document.querySelector("#form-member .plain").textContent = "Your Opus Juris account. We email you a code.";
      // back from Microsoft, its answer is checked first; otherwise the member's form, with Microsoft above it when it is on
      if (!fromMicrosoft) asMember(true);
    }
    if (fromGoogle && !forWord) {
      // back from Google: sign in with its answer at once
      held = { google: fromGoogle };
      fromGoogle = "";
      signing(true);
      send("");
      return;
    }
    if (fromMicrosoft) {
      held = { microsoft: fromMicrosoft };
      fromMicrosoft = "";
      signing(true);
      send("");
      return;
    }
    if (googleFailed && !forWord) say("Google sign-in did not finish.");
    if (microsoftFailed) say("Microsoft sign-in did not finish.");
    if (!forWord) $("ref").focus();
  }, function () { stop("No connection. Try again."); });

  // the buttons above the form: Google for a firm's account, Microsoft for a
  // firm's account or a member; none while an answer is checked or a code is typed
  function providers(who) {
    var g = googleOn && who === "firm", m = microsoftOn && (who === "firm" || who === "member");
    $("google").classList.toggle("hidden", !g);
    $("microsoft").classList.toggle("hidden", !m);
    $("google-block").classList.toggle("hidden", !g && !m);
  }
  // while Google's or Microsoft's answer is checked, nothing to type
  function signing(on) {
    if (forWord) {
      // Word's sign-in never shows the firm's form: the member's form comes back when the answer was no good
      $("form-sign").classList.add("hidden");
      if (on) { $("form-member").classList.add("hidden"); providers(""); } else asMember(true);
      return;
    }
    $("form-sign").classList.toggle("hidden", on);
    providers(on ? "" : "firm");
  }

  // the code: six boxes, one digit each, as the app's own code screens draw them.
  // A digit moves on to the next box; several at once (a paste, a code filled
  // in by the browser) spread over the boxes from where they land.
  var boxes = [];
  function code() { return boxes.map(function (x) { return x.value; }).join(""); }
  function focusBox(i) { var x = boxes[Math.max(0, Math.min(5, i))]; x.focus(); x.select(); }
  function codeChanged() {
    boxes.forEach(function (x) { x.classList.toggle("filled", !!x.value); });
    $("verify").disabled = code().length !== 6;
    say("");
  }
  function spread(digits, from) {
    for (var k = 0; k < digits.length && from + k < 6; k++) boxes[from + k].value = digits[k];
    codeChanged();
    focusBox(from + digits.length);
    if (code().length === 6) send(code());
  }
  function clearCode() { boxes.forEach(function (x) { x.value = ""; }); codeChanged(); }
  for (var i = 0; i < 6; i++) {
    (function (at) {
      var box = document.createElement("input");
      box.type = "text";
      box.inputMode = "numeric";
      box.autocomplete = at === 0 ? "one-time-code" : "off";
      box.setAttribute("aria-label", "Digit " + (at + 1));
      box.addEventListener("focus", function () { box.select(); });
      box.addEventListener("input", function () {
        var digits = box.value.replace(/[^0-9]/g, "");
        box.value = "";
        if (digits) spread(digits.slice(0, 6 - at), at); else codeChanged();
      });
      box.addEventListener("paste", function (e) {
        var digits = String((e.clipboardData || window.clipboardData).getData("text") || "").replace(/[^0-9]/g, "").slice(0, 6);
        if (!digits) return;
        e.preventDefault();
        if (digits.length === 6) boxes.forEach(function (x) { x.value = ""; });
        spread(digits.length === 6 ? digits : digits.slice(0, 6 - at), digits.length === 6 ? 0 : at);
      });
      box.addEventListener("keydown", function (e) {
        if (e.key === "Backspace") {
          e.preventDefault();
          if (box.value) box.value = ""; else if (at > 0) { boxes[at - 1].value = ""; focusBox(at - 1); }
          codeChanged();
        } else if (e.key === "ArrowLeft" && at > 0) { e.preventDefault(); focusBox(at - 1); }
        else if (e.key === "ArrowRight" && at < 5) { e.preventDefault(); focusBox(at + 1); }
      });
      $("code-row").appendChild(box);
      boxes.push(box);
    })(i);
  }

  function send(withCode) {
    if (busy || !held) return;
    busy = true;
    say("");
    $("sign").disabled = true;
    $("verify").disabled = true;
    var data = held.google ? { req: req, google: held.google }
      : held.microsoft ? { req: req, microsoft: held.microsoft }
      : held.member ? { req: req, member: true, email: held.email }
      : { req: req, ref: held.ref, email: held.email, password: held.password };
    if (withCode) data.code = withCode;
    post("/api/connect/approve", data).then(function (j) {
      busy = false;
      $("sign").disabled = false;
      if (j.ok && j.redirect) {
        held = null;
        show("done");
        location.replace(j.redirect);
        return;
      }
      if (j.ok && j.need === "code") {
        $("form-sign").classList.add("hidden");
        providers("");
        $("form-code").classList.remove("hidden");
        focusBox(0);
        return;
      }
      if (j.status === 400 && /expired/i.test(j.error || "")) { held = null; stop(j.error); return; }
      if (withCode) { clearCode(); focusBox(0); }
      else if (held.google || held.microsoft) { held = null; signing(false); if (!forWord) $("ref").focus(); }
      say(j.error || "Something went wrong. Try again.");
    }, function () {
      busy = false;
      if (held && (held.google || held.microsoft) && !withCode) { held = null; signing(false); }
      $("sign").disabled = false;
      $("verify").disabled = code().length !== 6;
      say("No connection. Try again.");
    });
  }

  $("form-sign").addEventListener("submit", function (e) {
    e.preventDefault();
    held = { ref: $("ref").value.trim(), email: $("email").value.trim(), password: $("password").value };
    send("");
  });
  // An MCP-only member (no firm): their email, then the code emailed to it.
  function asMember(on) {
    $("form-sign").classList.toggle("hidden", on);
    providers(on ? "member" : "firm");
    $("form-member").classList.toggle("hidden", !on);
    $("form-code").classList.add("hidden");
    $("code-label").textContent = "Authenticator code";
    say("");
    (on ? $("member-email") : $("ref")).focus();
  }
  $("as-member").addEventListener("click", function () { asMember(true); });
  $("as-firm").addEventListener("click", function () { if (forWord) return; held = null; asMember(false); });
  $("form-member").addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var email = $("member-email").value.trim();
    busy = true;
    say("");
    $("member-send").disabled = true;
    post("/api/connect/member-code", { req: req, email: email }).then(function (j) {
      busy = false;
      $("member-send").disabled = false;
      if (j.status === 400 && /expired/i.test(j.error || "")) { stop(j.error); return; }
      if (!j.ok) { say(j.error || "Something went wrong. Try again."); return; }
      held = { member: true, email: email };
      $("code-label").textContent = "Code sent to " + email;
      $("form-member").classList.add("hidden");
      providers("");
      $("form-code").classList.remove("hidden");
      clearCode();
      focusBox(0);
    }, function () {
      busy = false;
      $("member-send").disabled = false;
      say("No connection. Try again.");
    });
  });
  $("form-code").addEventListener("submit", function (e) {
    e.preventDefault();
    if (code().length === 6) send(code());
  });
  $("google").addEventListener("click", function () {
    if (busy) return;
    busy = true;
    say("");
    $("google").disabled = true;
    post("/api/connect/google", { req: req, ref: $("ref").value.trim() }).then(function (j) {
      if (j.ok && j.url) { location.assign(j.url); return; }
      busy = false;
      $("google").disabled = false;
      if (j.status === 400 && /expired/i.test(j.error || "")) { stop(j.error); return; }
      say(j.error || "Something went wrong. Try again.");
    }, function () {
      busy = false;
      $("google").disabled = false;
      say("No connection. Try again.");
    });
  });
  $("microsoft").addEventListener("click", function () {
    if (busy) return;
    busy = true;
    say("");
    $("microsoft").disabled = true;
    var member = !$("form-member").classList.contains("hidden");
    post("/api/connect/microsoft", member ? { req: req, member: true } : { req: req, ref: $("ref").value.trim() }).then(function (j) {
      if (j.ok && j.url) { location.assign(j.url); return; }
      busy = false;
      $("microsoft").disabled = false;
      if (j.status === 400 && /expired/i.test(j.error || "")) { stop(j.error); return; }
      say(j.error || "Something went wrong. Try again.");
    }, function () {
      busy = false;
      $("microsoft").disabled = false;
      say("No connection. Try again.");
    });
  });
  $("cancel").addEventListener("click", function () {
    held = null;
    post("/api/connect/deny", { req: req }).then(function (j) {
      if (j.ok && j.redirect) location.replace(j.redirect);
      else stop("Cancelled.");
    }, function () { stop("Cancelled."); });
  });
})();
