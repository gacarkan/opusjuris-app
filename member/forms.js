// The form pieces the Join page and the member's page share, in the site's own look instead of the browser's:
//   OJForms.pick(select)      a menu with a search box, drawn over a <select>, which keeps the value and still fires "change"
//   OJForms.refresh()         draws every menu again after its <select> was filled or set by the page
//   OJForms.problem(el, why)  a warning under one field ("" clears it); it clears itself when the field changes
//   OJForms.ask({...})        a question with two buttons, in place of confirm(); resolves true or false
(function () {
  "use strict";
  const picks = [];
  let open = null;
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function pick(select) {
    const id = select.id, label = document.querySelector('label[for="' + id + '"]');
    const wrap = make("div", "pick"), btn = make("button", "pick-btn"), val = make("span", "pick-val");
    const pop = make("div", "pick-pop hidden"), find = make("input", "pick-find"), list = make("ul", "pick-list"), none = make("div", "pick-none hidden", "No match");
    btn.type = "button"; btn.id = id + "-btn"; btn.append(val);
    btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    if (label) { label.id = label.id || id + "-label"; label.htmlFor = btn.id; val.id = id + "-val"; btn.setAttribute("aria-labelledby", label.id + " " + val.id); }
    find.type = "text"; find.placeholder = "Search"; find.autocomplete = "off"; find.spellcheck = false;
    find.setAttribute("role", "combobox"); find.setAttribute("aria-label", "Search practice areas"); find.setAttribute("aria-expanded", "true"); find.setAttribute("aria-controls", id + "-list");
    list.id = id + "-list"; list.setAttribute("role", "listbox");
    pop.append(find, list, none); select.after(wrap); wrap.append(select, btn, pop);
    select.classList.add("pick-native"); select.tabIndex = -1; select.setAttribute("aria-hidden", "true");
    let at = -1;
    const items = () => [...list.children];
    function mark(i) {
      const all = items();
      at = all.length ? Math.max(0, Math.min(all.length - 1, i)) : -1;
      all.forEach((li, k) => li.classList.toggle("at", k === at));
      if (at < 0) { find.removeAttribute("aria-activedescendant"); return; }
      find.setAttribute("aria-activedescendant", all[at].id);
      all[at].scrollIntoView({ block: "nearest" });
    }
    // An area already chosen in another menu is not offered again.
    const taken = () => picks.filter((p) => p.select !== select).map((p) => p.select.value).filter(Boolean);
    function draw() {
      const q = find.value.trim().toLowerCase(), gone = taken();
      list.textContent = "";
      [...select.options].forEach((o, k) => {
        if (!o.value && (select.required || q)) return;
        if (o.value && gone.includes(o.value)) return;
        if (q && !o.text.toLowerCase().includes(q)) return;
        const li = make("li", o.value === select.value ? "on" : "", o.text);
        li.id = id + "-o" + k; li.setAttribute("role", "option"); li.setAttribute("aria-selected", o.value === select.value ? "true" : "false"); li.dataset.v = o.value;
        list.append(li);
      });
      none.classList.toggle("hidden", !!list.children.length);
      mark(q ? 0 : Math.max(0, items().findIndex((li) => li.classList.contains("on"))));
    }
    const self = {
      select, btn,
      sync() { const o = select.options[select.selectedIndex]; val.textContent = o ? o.text : ""; btn.classList.toggle("unset", !select.value); },
      show() {
        if (open && open !== self) open.hide();
        open = self; find.value = ""; pop.classList.remove("hidden"); btn.setAttribute("aria-expanded", "true"); wrap.classList.add("open");
        // above the button when there is no room under it
        const r = btn.getBoundingClientRect();
        pop.classList.toggle("up", window.innerHeight - r.bottom < pop.offsetHeight + 16 && r.top > pop.offsetHeight + 16);
        draw(); find.focus({ preventScroll: true }); pop.scrollIntoView({ block: "nearest" });
      },
      hide(back) { if (open === self) open = null; pop.classList.add("hidden"); btn.setAttribute("aria-expanded", "false"); wrap.classList.remove("open"); if (back) btn.focus(); },
    };
    function choose(li) {
      if (!li) return;
      const changed = select.value !== li.dataset.v;
      select.value = li.dataset.v; self.sync(); self.hide(true);
      if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    btn.addEventListener("click", () => (open === self ? self.hide() : self.show()));
    btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); self.show(); } });
    find.addEventListener("input", draw);
    find.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); mark(at + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(at - 1); }
      else if (e.key === "Enter") { e.preventDefault(); choose(items()[at]); }
      else if (e.key === "Escape") { e.preventDefault(); self.hide(true); }
      else if (e.key === "Tab") self.hide(true);
    });
    list.addEventListener("mousemove", (e) => { const li = e.target.closest("li"); if (li && !li.classList.contains("at")) mark(items().indexOf(li)); });
    list.addEventListener("click", (e) => choose(e.target.closest("li")));
    picks.push(self); self.sync();
    return self;
  }
  document.addEventListener("pointerdown", (e) => { if (open && !e.target.closest(".pick.open")) open.hide(); });
  const refresh = () => picks.forEach((p) => p.sync());

  function problem(el, why) {
    const field = el.closest(".field");
    if (!field) return;
    const p = picks.find((x) => x.select === el), on = p ? p.btn : el;
    let said = field.querySelector(".why");
    if (!said) {
      said = make("div", "why"); said.id = el.id + "-why"; field.append(said);
      const clear = () => problem(el, "");
      el.addEventListener("input", clear); el.addEventListener("change", clear);
    }
    said.textContent = why || "";
    field.classList.toggle("bad", !!why);
    if (why) { on.setAttribute("aria-invalid", "true"); on.setAttribute("aria-describedby", said.id); }
    else { on.removeAttribute("aria-invalid"); on.removeAttribute("aria-describedby"); }
  }
  const focus = (el) => { const p = picks.find((x) => x.select === el); (p ? p.btn : el).focus(); };

  function ask(q) {
    return new Promise((done) => {
      const d = make("dialog", "ask"), h = make("h2", "", q.title), t = make("p", "", q.text), row = make("div", "ask-row");
      const no = make("button", "btn quiet", q.no || "Cancel"), yes = make("button", "btn" + (q.danger ? " danger" : ""), q.yes || "Continue");
      h.id = "ask-title"; d.setAttribute("aria-labelledby", h.id); no.type = yes.type = "button";
      row.append(no, yes); d.append(h, t, row); document.body.append(d);
      let answer = false;
      yes.addEventListener("click", () => { answer = true; d.close(); });
      no.addEventListener("click", () => d.close());
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
      d.addEventListener("close", () => { d.remove(); done(answer); });
      d.showModal(); no.focus();
    });
  }
  window.OJForms = { pick, refresh, problem, focus, ask };
})();
