// One document. The guide sidebar links to sections without replacing their contents.
;(() => {
  "use strict"
  const base = "https://api.opusjuris.com/api/v2"
  const routes = window.OJApiRoutes
  const html = text => String(text).replace(/[&<>"']/g, c =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])
  const method = verb => '<span class="verb '+verb+'">'+verb+'</span>'
  const link = path => '<button class="api-anchor" data-api-link="'+path+'">Copy link</button>'
  const groups = {
    cases: "Cases", "case-groups": "Case groups", tasks: "Tasks and notes", timesheets: "Timesheets",
    timers: "Timers", expenses: "Expenses and receipts", shipments: "Shipments", subpoenas: "Subpoenas"
  }
  function page(id, title, words, content) {
    return {id, title, where:words, lead:"", steps:[], tip:[], content}
  }
  function code(label, source, copy = source) {
    return '<div class="api-code"><div><strong>'+html(label)+'</strong><button data-copy="'+html(copy)+'">Copy</button></div>'+
      '<pre><code>'+html(source)+'</code></pre></div>'
  }
  function table(headers, rows) {
    return '<div class="api-table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join("")+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>'
  }
  function curl(route) {
    const args={...route.sample}
    const path=route.path.replace(/\{(\w+)\}/g,(_,key)=>{
      const value=args[key]
      delete args[key]
      return encodeURIComponent(value)
    })
    const query=new URLSearchParams()
    const writing=route.method!=="GET"
    if(!writing) for(const [key,value] of Object.entries(args)) {
      for(const item of [].concat(value)) query.append(key,item)
    }
    const url=base+path+(query.toString()?"?"+query:"")
    const parts=["curl -sS "+(writing?"-X "+route.method+" ":"")+"'"+url+"'",
      '-H "Authorization: Bearer $OPUS_API_TOKEN"']
    if(writing) parts.push("-H 'Content-Type: application/json'", '-H "Idempotency-Key: $REQUEST_ID"',
      "--data-raw '"+JSON.stringify(args).replaceAll("'","'\\''")+"'")
    return code("cURL",parts.join(" \\\n  "),parts.join(" "))
  }
  const intro=[
    page("start","First request","quick start cURL token base URL GET /cases",
      '<p>Set <code>OPUS_API_TOKEN</code> in your integration’s environment. With <code>cases:read</code>, request up to five visible cases. The examples use a Bash-compatible shell and sample records.</p>'+
      curl({path:"/cases",method:"GET",sample:{limit:5}})+
      '<p>Read <code>data.items</code> and keep the <code>case_ref</code> exactly as returned. A successful search with no matches looks like this.</p>'+
      code("200 · JSON",'{"ok":true,"data":{"items":[],"total":0,"next_offset":null}}')),
    page("authentication","Authentication and scopes","authorization bearer API tokens Developer permissions API keys read write renew revoke expiry",
      '<p>In the portal, open <strong>Developer → API tokens → New API token</strong>. Name the integration, select its permissions and create the token. Copy the secret once into your server’s secret store. Send the API token with each HTTPS request. MCP tokens cannot authenticate here.</p>'+
      code("Request header","Authorization: Bearer $OPUS_API_TOKEN")+
      '<p>Each token acts as the issuing firm administrator. The account must be active and the issuer must retain permission to manage API keys. Case restrictions and role checks still apply. Select both scopes when an integration reads and writes.</p>'+
      table(["Resources","GET","POST and PATCH"],[
        ["Cases and case groups","cases","cases"],["Tasks and notes","tasks","tasks"],
        ["Timesheets and timers","time","time"],["Expenses and receipts","expenses","expenses"],
        ["Shipments and subpoenas","shipping","shipping"]
      ].map(([resource,read,write])=>[resource,"<code>"+read+":read</code>","<code>"+write+":write</code>"]))+
      '<p>Tokens default to 90 days. Choose 1–365 days or <strong>Never expires</strong> where enabled. You can edit scopes without changing the secret. To rotate it, create a replacement, switch the integration and revoke the old token.</p>'),
    page("requests","Filters and pagination","request parameters GET q limit offset statuses next_offset date sorting case_source builtin",
      '<p>Send GET parameters in the query string. Use each name once, except for task statuses. Send one <code>statuses</code> parameter per value, for example <code>?statuses=Stuck&amp;statuses=Done</code>. Names and status values are case-sensitive. Text search with <code>q</code> ignores capitalization.</p>'+
      '<p>Use inclusive <code>start</code> and <code>end</code> dates in YYYY-MM-DD format. Tasks use the due date, timesheets the work date, expenses the expense date, shipments the shipping date and subpoenas the response deadline.</p>'+
      '<p>Lists return <code>data.items</code>, <code>data.total</code> and <code>data.next_offset</code>. The default page is 50 records, up to 200. Keep the filters and set <code>offset</code> to the returned <code>next_offset</code> until it is <code>null</code>. Summary endpoints calculate across all matches.</p>'+
      '<p>On the case, timesheet and expense searches, <code>case_source=builtin</code> selects the built-in directory for that request only. The result includes <code>case_source</code>. Existing access checks still apply.</p>'),
    page("ids","IDs and administrative work","record id external_id native UUID case_ref Monday administrative case 00000 general",
      '<p>Keep identifiers as strings. A case reference such as <code>00123</code> identifies a case. A record ID accepts the native lowercase UUID or the returned <code>external_id</code>. An imported record can retain a numeric Monday ID. New external IDs use <code>oj_</code> followed by a UUID. A group ID is a UUID.</p>'+
      '<p>Use <code>00000</code> for internal tasks, time, timers, expenses and shipments. It has no client, case folder or group. Administrative time and expenses are non-billable. They cannot receive approvals, overrides or receipts. To list administrative tasks, use <code>GET /tasks?case_ref=00000</code>.</p>'),
    page("writes","Writes and retries","POST PATCH JSON version conflicts idempotency key request_key 128 KiB batches",
      '<p>Send POST and PATCH data as one JSON object with <code>Content-Type: application/json</code>. Omit query parameters, unknown fields and any ID supplied in the path. Use <code>{}</code> for a write without fields. Change at least one editable field on an update. The request body limit is 128 KiB.</p>'+
      '<p>Set the example variable <code>REQUEST_ID</code> to a new unique value for each change. The optional <code>Idempotency-Key</code> header accepts 1–128 letters, digits, periods, underscores, colons or hyphens. Reuse it only for an identical retry. Never include <code>request_key</code> in JSON.</p>'+
      '<p>For a versioned edit, send the latest <code>version</code>. If the record changed, read it again before retrying. Batch updates accept up to 100 distinct identifiers and succeed or fail together. Match results by ID, since the response order can change.</p>'+
      '<p>Replace the sample IDs and addresses before running a write. A successful write changes firm records. Use integer minutes for time and integer cents for amounts.</p>'),
    page("errors","Responses and errors","success data error 400 401 403 404 409 413 429 503 throttle rate limit",
      '<p>Successful requests return <code>ok: true</code> and a <code>data</code> object. Each operation below describes its result inside <code>data</code>. On failure, inspect the HTTP status and the error message.</p>'+
      code("401 · JSON",'{"ok":false,"error":"A valid API token is required."}')+
      table(["Status","What to check"],[
        ["400","Check required fields, allowed values, date order and duplicate parameters."],
        ["401","Verify the Bearer header, API token, expiration and revocation."],
        ["403","Check the scope, issuer permission, case access and operation-specific rules."],
        ["404","Verify the record identifier and whether the case is available to the issuer."],
        ["409","Reload the version or resolve a duplicate ID or reused request key."],
        ["413","Reduce the JSON body to 131,072 bytes or less."],
        ["429","Pause and retry with backoff. The API limits calls to 120 per token per minute per worker. Repeated authentication failures can also trigger throttling."],
        ["503","A service is unavailable. Retry later with the original key for an identical write."]
      ]))
  ]

  // Match the same chapter/topic shape as the illustrated manuals for search and links.
  const chapters = [{slug:"guide",title:"Getting started",pages:intro}]
  const resource = r => r.path.endsWith("/tasks") ? "tasks" : r.path.split("/")[1]
  for(const [slug,title] of Object.entries(groups)) {
    const pages=routes.filter(r=>resource(r)===slug).map(r=>{
      const id=(r.method+r.path).toLowerCase().replace(/[{}]/g,"").replaceAll("/","-")
      return {...page(id,r.title,[r.method,r.path,r.scope,r.note,r.result,...r.fields.flat()].join(" ")),route:r}
    })
    chapters.push({slug,title,pages})
  }
  window.OJManuals.api=chapters
  const fieldHelp={
    q:"Matches text in visible records and client names.",
    email:"Filter by the member who recorded the entry.",
    external_id:"A record ID from the case directory.",
    ids:"Do not mix two IDs for the same record.",
    start:"First date to include.",end:"Last date to include.",
    due_by:"Include tasks due on or before this date.",
    file_id:"Existing case file ID with letters, digits, underscores or hyphens.",
    limit:"Defaults to 50.", offset:"Defaults to zero.",
    statuses:"Repeat the key for each status.",
    case_source:"Use the built-in case directory for this request.",
    version:"Use the latest record version.",
    is_subpoena:"Track a response separately from delivery.",
    response_due:"Subpoena response deadline.",
    billing_override_minutes:"Zero bills no time. Null restores recorded minutes."
  }
  function fields(r) {
    if(!r.fields.length) return '<p>No parameters.</p>'
    const rows=r.fields.map(([name,location,required,rule])=>{
      let hint=fieldHelp[name]
      if(name==="group_id") hint=location==="query"?"Use general for ungrouped cases.":"Use null for General."
      if(r.path.endsWith("/summary") && ["limit","offset"].includes(name)) hint="Ignored for totals."
      return ["<code>"+html(name).replaceAll("_","_<wbr>")+"</code>"+(required?'<span class="api-required">Required</span>':""),
        location,html(rule)+(hint?"<small>"+html(hint)+"</small>":"")]
    })
    return table(["Parameter","In","Accepted values"],rows)
  }
  function block(ch,p) {
    const id="api/"+ch.slug+"/"+p.id
    const r=p.route
    const title='<div class="api-title"><h3>'+html(p.title)+'</h3>'+link("#"+id)+'</div>'
    const common=' id="'+id+'" tabindex="-1"'
    if(!r) return '<section class="api-section"'+common+'>'+title+p.content+'</section>'
    return '<article class="api-section"'+common+' data-route="'+html(r.method+" "+r.path)+'">'+title+
      '<div class="api-path">'+method(r.method)+'<code>'+html(r.path)+'</code><span>Scope <code>'+html(r.scope)+'</code></span></div>'+
      '<p>'+html(r.note)+'</p><div class="api-columns"><div>'+fields(r)+'</div><div>'+curl(r)+
      '<p class="api-result"><strong>Response</strong>'+html(r.result)+'</p></div></div></article>'
  }
  function documentContent() {
    const jumps=chapters.slice(1).map(ch=>'<a href="#api/'+ch.slug+'">'+ch.title+'<span>'+ch.pages.length+'</span></a>')
    return '<div class="api-reference"><section class="api-banner"><p class="kicker">Developer &nbsp; / &nbsp; REST API v2</p>'+
      '<h1>API Reference</h1><p>Connect your firm’s systems to Opus Juris. Browse all '+routes.length+' operations below or search by method, path or field.</p>'+
      '<div class="api-base"><span>Base URL</span><code>'+base+'</code><button data-copy="'+base+'">Copy</button></div></section>'+
      '<nav class="api-jump" aria-label="Jump to a resource">'+jumps.join("")+'</nav>'+
      chapters.map(ch=>'<section class="api-group"><h2>'+html(ch.title)+'</h2>'+ch.pages.map(p=>block(ch,p)).join("")+'</section>').join("")+'</div>'
  }
  window.OJApi={
    document:documentContent,
    controls:embedded=>embedded ? '<button class="pdf-link" data-api-link="#api">Copy link</button>' :
      '<button class="pdf-link" id="apiPrint">Print / Save PDF</button>'
  }
})()
