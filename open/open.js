// A link from outside the app (an MCP client's answer, say) lands here with
// the authority after the #, so it is never sent to a server:
//   /open/#kind=case&cite=477%20U.S.%20317
// The page hands it to the Opus Juris app on this computer, which opens it
// in External Research: opusjuris://open?kind=case&cite=...
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  var kind = params.get("kind") === "statute" ? "statute" : "case";
  // one line of plain text, nothing a citation never holds
  var cite = String(params.get("cite") || "").replace(/[\x00-\x1f\x7f<>"`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!cite || !/[0-9]/.test(cite)) {
    $("none").classList.remove("hidden");
    return;
  }
  var target = "opusjuris://open?kind=" + kind + "&cite=" + encodeURIComponent(cite);
  $("cite").textContent = cite;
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
