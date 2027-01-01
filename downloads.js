// Both portals ask the accounts API for authorized releases from the shared
// drive. Only an opaque revision is sent back. No Drive IDs, URLs or keys
// are stored in the page or used as a link.
(() => {
  "use strict";
  const API = String(window.BILLING_CONFIG?.apiBase || "").replace(/\/+$/, "").replace(/\/api$/, "") + "/api/";
  const products = {
    desktop: ["Opus Juris Desktop", "The full suite for litigation work."],
    mini: ["Opus Juris Mini", "Cases, documents and chat in one window."],
    word: ["Opus Juris Word", "Close Microsoft Word before running the installer. Reopen Word to sign in."]
  };
  const channels = [["alpha", "Alpha", "Signed"], ["beta", "Beta", "Unsigned"]];
  const installer = /^(?:(?:Acarkan-Law-)?Opus-?Juris(?:-?(Mini|Word|Desktop))?)-Setup-(\d+\.\d+\.\d+(?:[.+-][a-z0-9.-]+)?)\.exe$/i;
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
  function trusted(file, allowed) {
    const info = fileInfo(file?.name);
    return info && allowed.includes(info.product) && info.product === file.product && info.version === file.version &&
      ["alpha", "beta"].includes(file.channel) && typeof file.published === "string" &&
      Number.isFinite(Date.parse(file.published)) && Number.isSafeInteger(file.size) && file.size > 0 &&
      typeof file.revision === "string" && /^[a-f0-9]{64}$/i.test(file.revision) && !("url" in file);
  }
  async function post(sb, route, body, signal) {
    const { data } = await sb.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("Sign in again to download.");
    let response;
    try {
      response = await fetch(API + route, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer",
        cache: "no-store", redirect: "error", signal
      });
    } catch { throw new Error("Could not reach the release service. Please refresh."); }
    if (response.status === 401 || response.status === 403)
      throw new Error("Download access could not be verified. Sign in again.");
    if (response.status === 409) throw Object.assign(new Error("That release changed. Please refresh."), { stale: true });
    if (response.status !== 200) throw new Error("Releases are temporarily unavailable. Please refresh.");
    return response;
  }
  async function read(sb, context, signal, allowed) {
    const response = await post(sb, "portal-installers", context, signal);
    const json = await response.json().catch(() => null);
    if (json?.ok !== true || !Array.isArray(json.files)) throw new Error("Could not read installer information. Please refresh.");
    const files = json.files.filter(file => trusted(file, allowed));
    return { files, partial: !!json.partial || files.length !== json.files.length };
  }
  async function download(sb, context, file, signal) {
    const { product, channel, revision } = file;
    const response = await post(sb, "download-installer", { ...context, product, channel, revision }, signal);
    const invalid = "The file did not match this release. Refresh and try again.";
    if (response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/octet-stream" ||
        Number(response.headers.get("content-length")) !== file.size) {
      await response.body?.cancel().catch(() => {});
      throw new Error(invalid);
    }
    // Let the browser spool large installers. Never navigate to a server-
    // supplied URL, or let a response header choose the local filename.
    const blob = await response.blob().catch(() => null);
    if (signal.aborted) return;
    if (!blob || blob.size !== file.size || await blob.slice(0, 2).text() !== "MZ") throw new Error(invalid);
    if (signal.aborted) return;
    const objectURL = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectURL;
    link.download = file.name;
    document.body.append(link);
    try { link.click(); }
    finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectURL), 60000);
    }
  }
  function card(key, files, save) {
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
        const button = el("button", "btn sm" + (channel === "beta" ? " quiet" : ""), "Download .exe");
        button.type = "button";
        button.title = file.name;
        button.setAttribute("aria-label", "Download " + products[key][0] + " " + title + ", " + signature);
        button.addEventListener("click", () => save(file, button));
        row.append(info, button);
      } else {
        row.append(el("span", "dl-missing", "No release available"));
      }
      section.append(row);
    }
    return section;
  }
  async function show(root, sb, account, ref, notice = "") {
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
      const context = account === "firm" ? { account, ref } : { account };
      const { files, partial } = await read(sb, context, signal, allowed);
      if (signal.aborted) return;
      files.sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
      const summary = partial ? "Some releases could not be checked. Refresh to try again." : "";
      status.textContent = [notice, summary].filter(Boolean).join(" ");
      async function save(file, button) {
        const controls = cards.querySelectorAll("button");
        controls.forEach(control => control.disabled = true);
        button.textContent = "Downloading…";
        status.textContent = "Downloading " + products[file.product][0] + " v" + file.version + "…";
        try {
          await download(sb, context, file, signal);
          status.textContent = summary;
        } catch (error) {
          if (signal.aborted) return;
          if (error.stale) {
            show(root, sb, account, ref, "That release changed. Choose a version from the refreshed list.");
            return;
          }
          status.textContent = error.message;
        } finally {
          controls.forEach(control => control.disabled = false);
          button.textContent = "Download .exe";
        }
      }
      cards.append(...allowed.map(k => card(k, files, save)));
      panel.append(el("p", "dl-note", "Alpha installers come from the signed releases folder. Check the publisher in Windows before installing. Beta installers are unsigned and may trigger a Windows warning."));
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
