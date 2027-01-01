// The account and member portals share the same Windows release browser.
// Product entitlements come from the signed-in account. The vendor feed checks
// them again before handing out any short-lived private-repository link.
(() => {
  "use strict";
  const repo = "gacarkan/opus-juris-releases";
  const products = {
    desktop: ["Opus Juris Desktop", "The full suite for litigation work."],
    mini: ["Opus Juris Mini", "Cases, documents and chat in one window."],
    word: ["Opus Juris Word", "Close Microsoft Word before running the installer. Reopen Word to sign in."]
  };
  const channels = [["alpha", "Alpha", "Signed"], ["beta", "Beta", "Unsigned"]];
  const installer = /^(?:(?:Acarkan-Law-)?Opus-?Juris(?:-?(Mini|Word|Desktop))?)-Setup-(\d+\.\d+\.\d+(?:[.+-][a-z0-9.-]+)?)\.exe$/i;
  const cdns = ["release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com"];
  const rootURL = String(window.BILLING_CONFIG?.supabaseUrl || "").replace(/\/+$/, "");
  const releaseDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  let mount, controller;
  const el = (tag, css, content) => {
    const node = document.createElement(tag);
    if (css) node.className = css;
    if (content != null) node.textContent = content;
    return node;
  };
  function clear() {
    controller?.abort();
    mount?.replaceChildren();
    mount = null;
  }
  function fileInfo(name) {
    const match = typeof name === "string" && installer.exec(name);
    return match && { product: (match[1] || "desktop").toLowerCase(), version: match[2] };
  }
  function trusted(file, allowed, publicRepo) {
    try {
      const info = fileInfo(file.name), u = new URL(file.url);
      if (!info || !allowed.includes(info.product) || info.product !== file.product || info.version !== file.version ||
          !["alpha", "beta"].includes(file.channel) || !Number.isFinite(Date.parse(file.published)) ||
          u.protocol !== "https:" || u.username || u.password || u.port) return false;
      if (!publicRepo) return cdns.includes(u.hostname);
      const prefix = "/" + repo + "/releases/download/";
      const path = u.pathname.slice(prefix.length).split("/");
      return u.hostname === "github.com" && !u.search && !u.hash && u.pathname.startsWith(prefix) &&
        path.length === 2 && /^[\w.+-]+$/.test(path[0]) && decodeURIComponent(path[1]) === file.name;
    } catch { return false; }
  }
  // The public release archive is a fallback during a feed outage. Only
  // publish explicitly labeled assets here. No inference from prerelease,
  // latest.yml, the version, or an absent signature label.
  async function publicArchive(signal, allowed) {
    const files = [];
    for (let page = 1; page <= 5; page++) {
      const res = await fetch("https://api.github.com/repos/" + repo + "/releases?per_page=100&page=" + page,
        { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal });
      if (!res.ok) throw new Error("Could not reach the release archive. Please refresh.");
      const list = await res.json();
      if (!Array.isArray(list)) throw new Error("Could not read the release archive. Please refresh.");
      for (const r of list) {
        if (r.draft !== false || !r.published_at) continue;
        for (const a of r.assets || []) {
          const info = fileInfo(a.name);
          if (!info || a.state !== "uploaded" || !allowed.includes(info.product)) continue;
          const label = [a.label || "", a.name].join(" ");
          const signed = /\bsigned\b/i.test(label), unsigned = /\bunsigned\b/i.test(label);
          if (signed === unsigned) continue;
          const file = { ...info, channel: signed ? "alpha" : "beta", url: a.browser_download_url,
            size: a.size, name: a.name, published: r.published_at };
          if (trusted(file, allowed, true)) files.push(file);
        }
      }
      if (list.length < 100 || new Set(files.map(f => f.product + f.channel)).size === allowed.length * 2) break;
    }
    return { files, archive: true };
  }
  async function read(sb, account, ref, signal, allowed) {
    const { data } = await sb.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("Sign in again to download.");
    let response;
    try {
      response = await fetch(rootURL + "/functions/v1/update/portal-installers", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ account, ref }), credentials: "omit", referrerPolicy: "no-referrer",
        cache: "no-store", redirect: "error", signal
      });
    } catch (error) { if (signal.aborted) throw error; }
    if (response?.status === 403 || response?.status === 401) throw new Error("Download access could not be verified. Sign in again.");
    if (!response?.ok) return publicArchive(signal, allowed);
    const json = await response.json();
    if (!json.ok || !Array.isArray(json.files)) throw new Error("Could not read installer information. Please refresh.");
    return { files: json.files.filter(file => trusted(file, allowed, false)), partial: !!json.partial };
  }
  function card(key, files, archive) {
    const section = el("section", "dl-card");
    const intro = el("div", "dl-intro");
    intro.append(el("h2", "", products[key][0]), el("p", "", products[key][1]));
    section.append(intro);
    for (const [channel, title, signature] of channels) {
      const file = files.find(f => f.product === key && f.channel === channel);
      const row = el("div", "dl-line"), id = el("div", "dl-id");
      id.append(el("strong", "", title), el("span", "dl-badge dl-" + channel, signature));
      row.append(id);
      if (file) {
        const info = el("div", "dl-info");
        const size = Number.isFinite(file.size) && file.size > 0 ? " · " + (file.size / 1048576).toFixed(1) + " MB" : "";
        info.append(el("b", "", "v" + file.version), el("span", "", releaseDate.format(new Date(file.published)) + size));
        const link = el("a", "btn sm" + (channel === "beta" ? " quiet" : ""), "Download .exe");
        link.href = file.url;
        link.referrerPolicy = "no-referrer";
        link.rel = "noopener noreferrer";
        link.title = file.name;
        link.setAttribute("aria-label", "Download " + products[key][0] + " " + title + ", " + signature);
        row.append(info, link);
      } else {
        row.append(el("span", "dl-missing", archive ? "No labeled release found" : "No release available"));
      }
      section.append(row);
    }
    return section;
  }
  async function show(root, sb, account, ref) {
    clear();
    const request = new AbortController();
    controller = request;
    const { signal } = request;
    const allowed = account === "firm" ? ["desktop", "mini"] : ["word"];
    mount = root;
    const panel = el("div", "dl-panel"), heading = el("div", "dl-header"), title = el("div");
    title.append(el("h1", "", "Download"), el("p", "", "Latest Windows installers for your account"));
    const retry = el("button", "btn sm quiet", "Refresh");
    retry.type = "button";
    retry.disabled = true;
    retry.onclick = () => show(root, sb, account, ref);
    heading.append(title, retry);
    const status = el("div", "dl-status", "Checking for releases…");
    status.setAttribute("role", "status");
    const cards = el("div", "dl-cards");
    panel.append(heading, status, cards);
    root.replaceChildren(panel);
    const timeout = setTimeout(() => request.abort(), 45000);
    try {
      const { files, archive, partial } = await read(sb, account, ref, signal, allowed);
      if (signal.aborted) return;
      files.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
      status.textContent = archive
        ? "The live feed is unavailable. Showing publisher-labeled releases from the public archive. Signatures have not been checked."
        : partial ? "Some releases could not be checked. Refresh to try again." : "";
      cards.append(...allowed.map(k => card(k, files, archive)));
      const note = archive ? "Check the publisher in Windows before installing." :
        "Alpha installers contain an embedded signature. Check the publisher in Windows before installing. Refresh to renew expired links.";
      panel.append(el("p", "dl-note", note + " Beta installers are unsigned and may trigger a Windows warning."));
    } catch (error) {
      if (mount === root && controller.signal === signal)
        status.textContent = signal.aborted ? "The request timed out. Please refresh." : error.message;
    } finally {
      clearTimeout(timeout);
      retry.disabled = false;
    }
  }
  window.OJDownloads = { clear, show };
})();
