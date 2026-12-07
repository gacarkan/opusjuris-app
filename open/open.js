// A link from outside the app (an MCP client's answer, say) lands here with
// the authority after the #, so it is never sent to a server:
//   /open/#kind=case&cite=477%20U.S.%20317
// The page hands it to the Opus Juris app on this computer, which opens it
// in External Research: opusjuris://open?kind=case&cite=...
// A filing a chat saved for Precision Draft comes by its id:
//   /open/#kind=filing&id=<uuid>&name=00999%20-%202026-12-07%20Motion
// and opens there: opusjuris://open?kind=filing&id=<uuid>
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  var clean = function (v, n) { return String(v || "").replace(/[\x00-\x1f\x7f<>"`]/g, " ").replace(/\s+/g, " ").trim().slice(0, n); };
  if (params.get("kind") === "filing") {
    var id = String(params.get("id") || "").trim().toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      $("none").classList.remove("hidden");
      return;
    }
    var fname = clean(params.get("name"), 200);
    var ftarget = "opusjuris://open?kind=filing&id=" + id;
    $("cite").textContent = fname || "Saved filing";
    $("go").href = ftarget;
    $("where").textContent = "Opens in Precision Draft. Opus Juris must be installed and up to date on this computer.";
    $("ready").classList.remove("hidden");
    document.title = (fname || "Saved filing") + " | Opus Juris";
    try { location.href = ftarget; } catch (_e) { /* the button is there */ }
    return;
  }
  var kind = params.get("kind") === "statute" ? "statute" : "case";
  // one line of plain text, nothing a citation never holds
  var cite = String(params.get("cite") || "").replace(/[\x00-\x1f\x7f<>"`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!cite || !/[0-9]/.test(cite)) {
    $("none").classList.remove("hidden");
    return;
  }
  // the case's name, when the link carries one: shown here, never sent on
  var name = String(params.get("name") || "").replace(/[\x00-\x1f\x7f<>"`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  var target = "opusjuris://open?kind=" + kind + "&cite=" + encodeURIComponent(cite);
  $("cite").textContent = name ? name + ", " + cite : cite;
  $("go").href = target;
  if (kind === "case") {
    $("search").href = "https://www.courtlistener.com/?q=" + encodeURIComponent(cite);
    $("more").classList.remove("hidden");
  }
  $("ready").classList.remove("hidden");
  document.title = cite + " | Opus Juris";
  // try once on arrival; the button stays for a browser that wants a click
  try { location.href = target; } catch (_e) { /* the button is there */ }
})();
