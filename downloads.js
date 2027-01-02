// Session credentials go only to the installer function. The signed Storage
// URLs are transient and never become navigable links or page content.
(() => {
  "use strict";
  const project = "https://zmoxcoasqqozqkopbbrk.supabase.co";
  const API = project + "/functions/v1/portal-installers";
  const storage = project + "/storage/v1/object/sign/portal-installers/";
  const partLimit = 5 * 1048576, maxParts = 128;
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
      file.size <= maxParts * partLimit && typeof file.revision === "string" &&
      /^[a-f0-9]{64}$/.test(file.revision) && !("url" in file);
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
    const response = await post(sb, "", context, signal);
    const json = await response.json().catch(() => null);
    if (json?.ok !== true || !Array.isArray(json.files)) throw new Error("Could not read installer information. Please refresh.");
    const files = json.files.filter(file => trusted(file, allowed));
    return { files, partial: !!json.partial || files.length !== json.files.length };
  }
  const invalid = "The file did not match this release. Refresh and try again.";
  function validateParts(manifest, file) {
    const parts = manifest?.parts;
    if (manifest?.ok !== true || manifest.revision !== file.revision || manifest.size !== file.size ||
        !Array.isArray(parts) || !parts.length || parts.length > maxParts) throw new Error(invalid);
    let total = 0;
    const checked = parts.map((part, index) => {
      // Exact prefix also rejects userinfo, alternate ports, path normalization
      // and a signed link for another product, revision or part number.
      const prefix = storage + file.revision + "/" + index + "?token=";
      if (!Number.isSafeInteger(part?.size) || part.size <= 0 || part.size > partLimit ||
          typeof part.url !== "string" || !part.url.startsWith(prefix) ||
          !/^[A-Za-z0-9_.-]+$/.test(part.url.slice(prefix.length))) throw new Error(invalid);
      const offset = total;
      total += part.size;
      return { ...part, offset };
    });
    if (total !== file.size) throw new Error(invalid);
    return checked;
  }
  async function fetchPart(part, buffer, signal) {
    let response;
    try {
      response = await fetch(part.url, {
        method: "GET", credentials: "omit", referrerPolicy: "no-referrer",
        cache: "no-store", redirect: "error", signal
      });
    } catch { throw new Error("Could not download the installer. Please refresh."); }
    const length = response.headers.get("content-length");
    if (response.status !== 200 || response.redirected ||
        response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/octet-stream" ||
        (length !== null && length !== String(part.size))) {
      await response.body?.cancel().catch(() => {});
      throw new Error(invalid);
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error(invalid);
    let received = 0;
    while (true) {
      const {done, value} = await reader.read().catch(() => { throw new Error(invalid); });
      if (done) break;
      if (received + value.length > part.size) {
        await reader.cancel().catch(() => {});
        throw new Error(invalid);
      }
      buffer.set(value, part.offset + received);
      received += value.length;
    }
    if (received !== part.size) throw new Error(invalid);
  }
  async function download(sb, context, file, signal, progress) {
    const { product, channel, revision } = file;
    if (!window.crypto?.subtle) throw new Error("Open the portal in a secure browser to verify this installer.");
    const transfer = new AbortController();
    let timer, renewAt, pending, failure, parts, buffer;
    const stop = () => {
      clearTimeout(timer);
      transfer.abort();
    };
    if (signal.aborted) return;
    signal.addEventListener("abort", stop, { once: true });
    // Storage grants last five minutes. Refresh the signed URLs together,
    // using a fresh account session and the original release on every POST.
    async function authorize() {
      const due = Date.now() + 210000;
      const response = await post(sb, "/download", { ...context, product, channel, revision }, transfer.signal);
      const updated = validateParts(await response.json().catch(() => null), file);
      if (transfer.signal.aborted) return;
      if (parts && (updated.length !== parts.length || updated.some((p, i) => p.size !== parts[i].size)))
        throw new Error(invalid);
      if (Date.now() >= due) throw new Error("The request timed out. Please refresh.");
      parts = updated;
      renewAt = due;
      timer = setTimeout(renew, due - Date.now());
    }
    function renew() {
      if (pending || transfer.signal.aborted) return pending;
      clearTimeout(timer);
      pending = authorize().catch(error => {
        failure = error;
        stop();
      }).finally(() => { pending = null; });
      return pending;
    }
    let next = 0, received = 0;
    async function worker() {
      while (!transfer.signal.aborted) {
        // Background tabs can delay timers. Don't start a part or finish a
        // slow transfer until the in-flight permission check has succeeded.
        if (pending || Date.now() >= renewAt) await renew();
        if (transfer.signal.aborted || next >= parts.length) return;
        const part = parts[next++];
        await fetchPart(part, buffer, transfer.signal);
        if (transfer.signal.aborted) return;
        received += part.size;
        progress(received === file.size ? "Verifying installer…" :
          "Downloading " + products[product][0] + "… " + Math.floor(100 * received / file.size) + "%");
      }
    }
    try {
      await authorize();
      if (transfer.signal.aborted) return;
      buffer = new Uint8Array(file.size);
      await Promise.all(Array.from({length: Math.min(4, parts.length)}, worker));
      if (failure) throw failure;
    } catch (error) {
      // Prefer the renewal refusal over the resulting part cancellation.
      throw failure || error;
    } finally {
      signal.removeEventListener("abort", stop);
      stop();
    }
    if (signal.aborted) return;
    const digest = await window.crypto.subtle.digest("SHA-256", buffer);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (hash !== revision || buffer[0] !== 0x4d || buffer[1] !== 0x5a) throw new Error(invalid);
    if (signal.aborted) return;
    const blob = new Blob([buffer], {type: "application/octet-stream"});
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
    const rows = channels.map(([channel, title, signature]) => ({
      channel, title, signature, file: files.find(f => f.product === key && f.channel === channel)
    }));
    rows.sort((a, b) => (b.file ? Date.parse(b.file.published) : -Infinity) -
      (a.file ? Date.parse(a.file.published) : -Infinity));
    for (const {channel, title, signature, file} of rows) {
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
          await download(sb, context, file, signal, message => { status.textContent = message; });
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
      panel.append(el("p", "dl-note", "Alpha installers are signed. Check the publisher in Windows before installing. Beta installers are unsigned and may trigger a Windows warning."));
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
