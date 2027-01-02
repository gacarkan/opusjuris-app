;(() => {
  "use strict"
  const $ = id => document.getElementById(id)
  const data = window.OJManuals
  const embedded = window.parent !== window
  const pdfFiles = {
    suite: "Opus-Juris-User-Manual.pdf",
    mini: "Opus-Juris-Mini-Manual.pdf",
    word: "Opus-Juris-Standalone-Word-Tutorial.pdf",
    mcp: "Opus-Juris-MCP-Tutorial.pdf",
    pdfTools: "Opus-Juris-Mini-PDF-Tutorial.pdf"
  }
  const products = {
    ...(data.api ? {api: {name: "API Reference"}} : {}),
    suite: {name: "Full Suite", caption: "Find a case, assign work and take a document from first draft to signature. Includes Desktop, Mini and the account portal.", hero: [3, 1]},
    mini: {name: "Mini", caption: "Find a case file, check today’s work and coordinate with your group. Follow a PDF through signing or trace a payment to an invoice.", hero: [0, 2]},
    word: {name: "Word Plugin", caption: "Work inside Microsoft Word. Revise selected text, check citations, read a decision and prepare a clean copy to share.", hero: [1, 1]},
    mcp: {name: "MCP", caption: "Connect Opus Juris to a chat app. Try example prompts for legal research, drafting and work on your firm’s cases.", hero: [4, 0]}
  }
  const icons = {
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v13h1"/>',
    book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
    list: '<path d="M4 6h2m4 0h10M4 12h2m4 0h10M4 18h2m4 0h10"/>'
  }
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[key]}</svg>`
  const escape = str => String(str).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])
  const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()
  const number = n => String(n).padStart(2,"0")
  const src = page => window.offlinePics?.[page.shot] || page.shot
  const pdfBase = location.protocol==="file:" ? "https://app.opusjuris.com/manuals/pdf/" : "pdf/"
  function pdfControl(id, name) {
    if (embedded) {
      return `<button class="pdf-link" type="button" data-pdf="${id}" aria-label="Copy PDF link for ${name}">${icon("copy")}Copy PDF link</button>`
    }
    return `<a class="pdf-link" href="${pdfBase}${pdfFiles[id]}" download="${pdfFiles[id]}" aria-label="Download PDF for ${name}">${icon("download")}Download PDF</a>`
  }
  const nav = $("chapters"), main = $("content"), search = $("query"), modal = $("lightbox")
  const urls = new Map()
  for (const [key, product] of Object.entries(products)) {
    product.pages = data[key].flatMap((ch,i) => ch.pages.map((page,j) => {
      const path = `#${key}/${ch.slug}/${page.id}`
      const item = {page,ch,i,j,path,words:norm([page.title, ch.title, page.where, page.lead, page.steps.flat().join(" "), ...page.tip, page.caption].join(" "))}
      urls.set(path,item)
      if (j===0) urls.set(`#${key}/${ch.slug}`,item)
      return item
    }))
  }
  // Preserve links sent before Desktop Word and Smart Draft had separate chapters.
  const original = "#suite/word-and-smart-draft"
  if (urls.has("#suite/smart-draft")) {
    urls.set(original, urls.get("#suite/smart-draft"))
    for (const item of products.suite.pages) {
      if (item.ch.slug === "smart-draft") urls.set(original+"/"+item.page.id, item)
    }
    for (const [oldId, newId] of [
      ["open-a-new-or-existing-word-document", "desktop-word-open"],
      ["work-with-a-passage-in-the-word-pane", "desktop-word-modes"]
    ]) {
      const target = urls.get("#suite/desktop-word/"+oldId) || urls.get("#suite/desktop-word/"+newId)
      if (target) urls.set(original+"/"+oldId, target)
    }
  }
  let key, product, current, path, picture, scale, timer
  const active = url => path===url ? ' aria-current="page"' : ""
  const itemLink = item => `<a href="${item.path}"${active(item.path)}>${escape(item.page.title)}</a>`
  const openChapters = new Set()
  function sidebar() {
    $("home").innerHTML = `<a href="#${key}"${active("#"+key)}>${icon("book")}${product.name} overview</a>` +
      (key==="mcp" ? `<a href="#mcp/tools"${active("#mcp/tools")}>${icon("list")}Tool directory</a>` : "")
    const terms = norm(search.value).split(" ").filter(Boolean)
    if (terms.length) {
      const matches = product.pages.filter(p => terms.every(t => p.words.includes(t)))
      const rank = p => terms.filter(t => norm(p.page.title).includes(t)).length
      matches.sort((a,b)=>rank(b)-rank(a))
      nav.innerHTML = `<p role="status">${matches.length} ${matches.length===1?"topic":"topics"} in ${product.name}</p>` +
        matches.map(m=>{
          const r=m.page.route
          const label=r ? r.method+" "+r.path : m.ch.title
          return `<a href="${m.path}"${active(m.path)}><b>${escape(label)}</b>${escape(m.page.title)}</a>`
        }).join("") +
        (matches.length?"":"<p>Try a shorter term or select another manual above.</p>")
      nav.scrollTop=0
      return
    }
    nav.innerHTML = data[key].map((ch,i) => {
      const id = key+"/"+ch.slug
      const open = ch===current?.ch || openChapters.has(id)
      return `<details data-id="${id}"${open?" open":""}><summary><span>${number(i+1)}</span><span>${escape(ch.title)}</span></summary><div>${product.pages.filter(p=>p.i===i).map(itemLink).join("")}</div></details>`
    }).join("")
    for (const details of nav.children) {
      details.addEventListener("toggle",()=>{
        if (!details.isConnected) return
        if (details.open) openChapters.add(details.dataset.id)
        else openChapters.delete(details.dataset.id)
      })
    }
    const link = nav.querySelector("[aria-current]")
    if (link) {
      const pos = link.getBoundingClientRect(), box = nav.getBoundingClientRect()
      if (pos.top<box.top || pos.bottom>box.bottom) nav.scrollTop += pos.top - box.top - box.height*.32
    } else nav.scrollTop=0
  }
  function overview() {
    const chapters = data[key]
    picture = chapters[product.hero[0]].pages[product.hero[1]]
    return `<section class="hero"><div><p class="kicker">Opus Juris &nbsp; / &nbsp; User manual</p>
      <h1>${product.name}</h1><p>${product.caption}</p>
      <a class="button" href="${product.pages[0].path}">Get started <span aria-hidden="true">→</span></a>
      ${key==="mcp" ? ' &nbsp; <a href="#mcp/tools">Browse tools</a>':""}</div>
      <button class="heroPic" id="enlarge" aria-label="Enlarge example screen"><img alt="${escape(picture.caption)}" src="${src(picture)}"></button></section>
      <div class="heading"><h2>Chapters</h2><span>${chapters.length} chapters · ${product.pages.length} topics</span></div>
      <div class="cards">${chapters.map((ch,i)=>`<section class="card"><small>${number(i+1)} &nbsp; / &nbsp; ${ch.pages.length} topics</small>
        <h3><a href="#${key}/${ch.slug}">${escape(ch.title)}</a></h3><p>${escape(ch.intro)}</p>
        <a href="#${key}/${ch.slug}" aria-label="Read ${escape(ch.title)}">Read chapter &nbsp; →</a></section>`).join("")}</div>`
  }
  function crumb(label) {
    return `<div class="crumb"><a href="#${key}">${product.name}</a><span aria-hidden="true">/</span>${escape(label)}<button id="copy">Copy link</button></div>`
  }
  function article() {
    const {page:p,i,ch} = current
    picture = p
    const n = product.pages.indexOf(current)
    const prev = product.pages[n-1], next = product.pages[n+1]
    return `<article>${crumb(number(i+1)+" · "+ch.title)}
      <h1>${escape(p.title)}</h1><p class="lead">${escape(p.lead)}</p>
      <div class="where">${escape(p.where)}</div>
      ${ch.slug==="mini-pdf-tools" ? `<div class="pdf-tutorial"><strong>Mini PDF tools tutorial</strong>${pdfControl("pdfTools","Mini PDF tools")}</div>` : ""}
      <div class="walk${p.size[1]>p.size[0]?" portrait":""}">
        <figure><button class="screen" id="enlarge" aria-label="Enlarge screenshot"><img src="${src(p)}" width="${p.size[0]}" height="${p.size[1]}" alt="${escape(p.caption)}"><span>↗ &nbsp; Enlarge screenshot</span></button><figcaption>${escape(p.caption)}</figcaption></figure>
        <div class="instructions"><ol>${p.steps.map(([name,desc])=>`<li><h3>${escape(name)}</h3><p>${escape(desc)}</p></li>`).join("")}</ol>
        <div class="tip"><strong>${escape(p.tip[0])}</strong><p>${escape(p.tip[1])}</p></div></div>
      </div><nav class="next" aria-label="Continue reading">
      <a rel="prev" href="${prev?.path||"#"+key}"><small>← Previous</small>${escape(prev?.page.title||product.name+" overview")}</a>
      <a rel="next" href="${next?.path||"#"+key}"><small>${next?"Next →":"Finish →"}</small>${escape(next?.page.title||product.name+" overview")}</a></nav></article>`
  }
  function directory() {
    return `${crumb("Tool directory")}<h1>MCP tool directory</h1><p class="lead">Look up a tool by name or category. Your chat app shows the tools available for your membership and firm permissions. You can ask in everyday language.</p>
      <div class="filters"><input id="toolQuery" type="search" placeholder="Find a tool or category" aria-label="Find a tool or category">
      <select id="tier" aria-label="Membership"><option value="all">All memberships</option><option value="member">MCP member</option><option value="suite">Full Suite</option></select>
      <select id="category" aria-label="Tool category"><option value="">All categories</option>${[...new Set(window.OJTools.map(t=>t[0]))].map(s=>`<option>${escape(s)}</option>`).join("")}</select></div>
      <div id="tools"></div>`
  }
  function filterTools() {
    const tier=$("tier").value, cat=$("category").value, terms=norm($("toolQuery").value).split(" ")
    const filtered=window.OJTools.filter(([g,n,t])=>(!cat||cat===g)&&(tier==="all"||t==="both"||t===tier)&&terms.every(s=>norm(g+" "+n).includes(s)))
    let group=""
    $("tools").innerHTML=`<p role="status">${filtered.length} ${filtered.length===1?"tool":"tools"}${filtered.length ? "" : " · Try another name or clear the filters."}</p>`+
      filtered.map(([g,n,t])=>{
        const heading=g===group?"":`<h2>${escape(g)}</h2>`
        group=g
        return `${heading}<div class="tool"><code>${escape(n)}</code><span>${{member:"MCP member",suite:"Full Suite",both:"Both memberships"}[t]}</span><button data-copy="${escape(n)}" aria-label="Copy ${escape(n)}">Copy</button></div>`
      }).join("")
  }

  const narrow = window.matchMedia("(max-width:880px)")
  function drawer(open) {
    open = narrow.matches && open
    $("shade").hidden=!open
    $("menu").setAttribute("aria-expanded",String(open))
    document.body.classList.toggle("drawer",open)
    main.inert=open
    if(open) { sidebar(); search.focus() }
  }
  function render() {
    $("notice").textContent=""
    const candidate=location.hash.split("/")[0].slice(1)
    const nextKey=Object.hasOwn(products,candidate)?candidate:"suite"
    const sameReference=key==="api" && nextKey==="api"
    if(key!==nextKey) search.value=""
    key=nextKey
    product=products[key]
    $("manualDownload").innerHTML=key==="api" ? window.OJApi.controls(embedded) : pdfControl(key,product.name)
    current=urls.get(location.hash)
    const tools=location.hash==="#mcp/tools"
    path=current?.path || (tools ? location.hash : "#"+key)
    if (modal.open) modal.close()
    if ($("copyDialog").open) $("copyDialog").close()
    drawer(false)
    for(const tab of $("products").children) {
      if(tab.hash==="#"+key) tab.setAttribute("aria-current","page")
      else tab.removeAttribute("aria-current")
    }
    search.placeholder="Search "+product.name
    sidebar()
    if(key==="api") {
      document.title = (current ? current.page.title+" · " : "")+"API Reference · Opus Juris"
      if(!sameReference) main.innerHTML=window.OJApi.document()
      const target=current && $(current.path.slice(1))
      if(target) {
        target.focus({preventScroll:true})
        target.scrollIntoView({block:"start"})
      } else {
        window.scrollTo(0,0)
        main.focus({preventScroll:true})
      }
      return
    }
    document.title = [current?.page.title || (tools?"Tool directory":""),product.name+" manual","Opus Juris"].filter(Boolean).join(" · ")
    main.innerHTML=tools?directory():current?article():overview()
    if(tools) {
      for(const id of ["toolQuery","category","tier"]) $(id).addEventListener("input",filterTools)
      filterTools()
    }
    $("enlarge")?.addEventListener("click",()=>{
      $("preview").src=src(picture)
      $("preview").alt=picture.caption
      $("caption").textContent=picture.title
      modal.showModal()
      zoom(0)
      $("close").focus()
    })
    window.scrollTo(0,0)
    main.focus({preventScroll:true})
  }
  function zoom(multiplier) {
    const img=$("preview"), canvas=$("canvas")
    const [w,h]=picture.size
    const fit=Math.min((canvas.clientWidth-26)/w,(canvas.clientHeight-26)/h,1)
    scale=multiplier?Math.min(Math.max(scale*multiplier,fit),4):fit
    img.style.width=w*scale+"px"
    img.style.height=h*scale+"px"
    $("small").disabled=scale<=fit
    $("big").disabled=scale>=4
    $("fit").title="Fit screenshot · "+Math.round(scale*100)+"%"
    if(!multiplier) canvas.scrollTo(0,0)
  }
  async function copy(text, pdf=false) {
    if (!embedded && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text)
        clearTimeout(timer)
        $("notice").textContent="Copied"
        timer=setTimeout(()=>{$("notice").textContent=""},1800)
        return
      } catch {} // A browser can block clipboard access even after a user click.
    }
    // The in-app frame permits neither clipboard access nor JavaScript prompts.
    $("copyLabel").textContent=pdf ? "Press Ctrl+C to copy the PDF link. Paste it into your browser’s address bar and press Enter." : "Press Ctrl+C or use Copy on your device"
    $("copyText").value=text
    $("copyDialog").showModal()
    $("copyText").focus()
    $("copyText").select()
  }
  $("copyDone").onclick=()=>$("copyDialog").close()
  $("big").onclick=()=>zoom(1.35)
  $("small").onclick=()=>zoom(1/1.35)
  $("fit").onclick=()=>zoom(0)
  $("close").onclick=()=>modal.close()
  modal.onclick=e=>{if (e.target===modal) modal.close()}
  window.addEventListener("resize",()=>{if(modal.open) zoom(0)})
  $("menu").onclick=()=>drawer(!document.body.classList.contains("drawer"))
  $("shade").onclick=()=>drawer(false)
  narrow.addEventListener("change",()=>drawer(false))
  search.addEventListener("input",sidebar)
  search.addEventListener("keydown",e=>{
    if(e.key==="Enter" && search.value.trim()) nav.querySelector("a")?.click()
  })
  document.addEventListener("keydown",e=>{
    if(modal.open || $("copyDialog").open) return
    if(e.key==="Escape") {
      if(search.value && e.target===search) {e.preventDefault(); search.value=""; sidebar()}
      else if(document.body.classList.contains("drawer")) {e.preventDefault(); drawer(false); $("menu").focus()}
    }
    if(e.key==="/" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.target.matches("input,select,textarea")) {
      e.preventDefault()
      drawer(true)
      search.focus()
      search.select()
    }
  })
  document.querySelector(".skip").onclick=e=>{e.preventDefault();drawer(false);main.focus()}
  document.addEventListener("click",e=>{
    if(e.target.closest("#apiPrint") && !embedded) window.print()
    const anchor=e.target.closest("[data-api-link]")
    if(anchor) copy(new URL(anchor.dataset.apiLink,location.href).href)
    const pdf=e.target.closest("button[data-pdf]")?.dataset.pdf
    if(pdf && Object.hasOwn(pdfFiles,pdf)) copy(new URL(pdfBase+pdfFiles[pdf],location.href).href,true)
    if(e.target.matches("#copy")) copy(location.href)
    if(e.target.dataset.copy) copy(e.target.dataset.copy)
    const link=e.target.closest("a")
    if(!link || !link.getAttribute("href").startsWith("#") || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.classList.contains("skip")) return
    if(link.closest("#home, #products, .brand")) {search.value="";sidebar()}
    if(link.hash===location.hash) render()
  })
  window.addEventListener("hashchange",render)
  render()
  // Signal readiness without disclosing search terms, account information or the current topic.
  if (embedded) window.parent.postMessage("opus-manual-ready", "*")
})()

