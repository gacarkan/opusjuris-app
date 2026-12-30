/* Opus Juris Word: what runs in the pane with no call to the server (short form, the citation format check,
 * the table of authorities' entries, where a citation's law is kept). BUNDLED by scripts/build-word.js from the
 * desktop app's lib/shortform.js, lib/ny-cite-form.js, lib/toa-mark.js, lib/authority-route.js and scripts/word/local-entry.js. Do not edit. */
(function () {
  "use strict";
  var mods = { citations: window.Citations, statutes: window.Statutes, bluebook: window.OpusBluebook };
  function def(name, fn) { var module = { exports: {} }; fn(module, module.exports, function (n) { return mods[String(n).replace(/^\.\//, "").replace(/\.js$/, "")]; }); mods[name] = module.exports; }
  def("shortform", function (module, exports, require) {


const { buildCitationRegex, canonicalize, splitCaseName, sanitizeCiteDashes, CAPTION_LEAD_RE } = require("./citations");
const { scanSpans: scanAuthoritySpans } = require("./statutes");

function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function parentheticalsEnd(src, pos) {
  let at = pos;
  for (;;) {
    const m = /^\s*\(/.exec(src.slice(at));
    if (!m) return at;
    let i = at + m[0].length, depth = 1;
    while (i < src.length && depth > 0) { const ch = src[i]; if (ch === "(") depth++; else if (ch === ")") depth--; i++; }
    if (depth > 0) return at;
    at = i;
  }
}

const COMMON_RE = /^(?:the\s+)?(?:united states(?:\s+of\s+america)?|u\.?s\.?a?\.?|state(?:\s+of)?|people|commonwealth|commissioner|comm'?r|secretary|sec'?y|in re|in the matter|matter of|estate of|ex parte|dep'?t|department|board of|city of|county of|town of|village of)\b/i;

const ET_AL_RE = /(?:,\s*|\s+)et\s+al\.?$/i;
const ENTITY_END_SRC = "(?:Inc|INC|inc)\\.?|Incorporated|L\\.?L\\.?C\\.?|P\\.?L\\.?L\\.?C\\.?|L\\.?L\\.?P\\.?|L\\.P\\.?|LP|(?:Co|CO)\\.?|(?:Corp|CORP)\\.?|(?:Ltd|LTD)\\.?|N\\.A\\.?|NA|P\\.C\\.?|PC|P\\.A\\.?|PA";

const ENTITY_END_RE = new RegExp("(?:,\\s*|\\s+)(?:" + ENTITY_END_SRC + ")$|,\\s*(?:N\\.V\\.?|S\\.A\\.?|F\\.S\\.B\\.?|FSB)$");

const ENTITY_WORD_RE = new RegExp("^(?:" + ENTITY_END_SRC + "|Corporation|Company|Limited),?$");
const PERSON_END_RE = /(?:,\s*|\s+)(?:Jr|Sr)\.?$|,\s*(?:M\.D\.?|D\.O\.?|Ph\.D\.?|Esq\.?|II|III|IV)$/;

function cleanParty(p) {
  let s = String(p || "").replace(/\s+/g, " ").trim().replace(/[,;\s]+$/, "");
  for (let i = 0; i < 6; i++) {
    const t = s.replace(ET_AL_RE, "").replace(ENTITY_END_RE, "").replace(PERSON_END_RE, "")
      .replace(/[,;\s]+$/, "").replace(/\s+(?:&|and)$/i, "").trim();

    if (!t || t === s) break;
    s = t;
  }
  return s;
}

const NAME_ABBR = new Set((
  "Acad Acct Admin Advert Agric Alt Alum Am Assoc Assocs Atl Auth Ave Bankr Bd Bhd Bldg Blvd Bros Bus Cas Cath Cent Chem " +
  "Cir Civ Cmty Cmtys Cnty Co Coll Com Comm Comp Comput Conf Cong Consol Const Constr Cont Coop Corp Corr Ct Ctr Def Dept " +
  "Det Dev Dir Dist Distrib Div Dr Econ Educ Elec Emp Emps Enter Enters Ent Envtl Equip Est Exch Exec Exp Fam Fed Fid Fin " +
  "Ft Gen Glob Gov Grp Guar Hon Hosp Hosps Hous Hwy Inc Indem Indep Indus Ins Inst Insts Inv Invs Jr Labs Liab " +
  "Litig Loc Ltd Mach Maint Mech Med Merch Mfg Mfr Mfrs Mgmt Mkt Mktg Mkts Mortg Mr Mrs Ms Mt Mun Mut Nat Ne Nw Org Orgs Pac " +
  "Pers Pharm Pharms Pkwy Pres Prob Prod Prods Prof Prop Props Prot Pub Rd Rehab Rels Reprod Res Ret Rev Rsch Ry Sav Sch Schs " +
  "Sci Scis Se Sec Serv Servs Soc Sr St Subcomm Sur Sw Sys Tel Telecomm Telecomms Tpk Tr Transcon Transp Trs Twp " +
  "Unif Univ Util Vill Wkly " +
  "Ala Ariz Ark Cal Colo Conn Del Fla Ga Haw Ill Ind Kan Ky La Md Mass Mich Minn Miss Mo Mont Neb Nev Okla Pa Tenn Tex Vt Va Wash " +
  "Wis Wyo Balt Bos Chi Dall Phila Phx Pitt Austl Brit Eng Eur Mex"
).split(" "));

const DOTTED_ABBR = new Set("U.S U.S.A N.Y N.J N.C N.H N.M N.D S.C S.D R.I D.C P.R V.I N.Y.C L.A S.F R.R S.S".split(" "));

const BARE_GOVERNMENT_RE = /^(?:(?:The\s+)?People(?:\s+of\s+the\s+State\s+of\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)?|State(?:\s+of\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)?|Commonwealth(?:\s+of\s+[A-Z][a-z]+)?|United\s+States(?:\s+of\s+America)?)$/;

const WORD_PERIOD_RE = /^(.*?)\.(['\u2019"\u201D)\]]*)$/;
const DOTTED_RE = /^(?:[A-Za-z]\.)+[A-Za-z]$/;
const INITIALS_RE = /^(?:[A-Z]\.){1,5}$/;
const APOS_ABBR_RE = /^[A-Za-z]+['\u2019][a-z]+$/;
const STREET_END_RE = /^(?:St|Str|Ave|Av|Blvd|Rd|Dr|Ln|Pl|Ct|Ter|Terr|Hwy|Pkwy|Sq)\.$/;
const LINK_WORD_RE = /^(?:&|and|of|the|for|by|in|on|at|to)$/i;
const LINE_BREAK_RE = /[\r\n\v\f\u2028\u2029]/;

const SIGNAL_RE = /^(?:[Ss]ee,?\s+e\.g\.,?|[Ss]ee(?:\s+also|\s+generally)?|[Cc]f\.?|Accord|Compare|But\s+see|But|[Ee]\.g\.,?|Contra(?!\s+Costa\b)|Generally|In(?!\s+(?:[Rr]e|RE|[Tt]he|Interest|Matter)\b)|Under(?!\s+(?:Seal|Armour)\b)|Applying)\s+/;

function isAbbrevWord(w) {
  const t = String(w || "").replace(/,$/, "");
  if (APOS_ABBR_RE.test(t) && !/['\u2019]s$/.test(t)) return true;
  return /\.$/.test(t);
}

function sentenceEnd(w, next, rest) {
  if (/[;:!?]$/.test(w)) return "hard";
  const m = WORD_PERIOD_RE.exec(w);
  if (!m) return "";
  if (m[2]) return "hard";
  const sig = SIGNAL_RE.exec(rest + " ");
  if (sig && sig[0].length < rest.length) return "hard";
  if (BARE_GOVERNMENT_RE.test(rest.trim())) return "hard";
  const core = m[1];
  if (ENTITY_WORD_RE.test(next)) return "";
  if (/^[A-Za-z]$/.test(core)) return (/\.,?$/.test(next) || next === "&") ? "" : "soft";
  if (DOTTED_RE.test(core)) return DOTTED_ABBR.has(core) ? "" : "soft";
  if (NAME_ABBR.has(core)) return "";
  if (/^[A-Z][a-z]+$/.test(core) && !/[aeiou]/i.test(core)) return "";
  return "soft";
}

function firstPartyStart(before) {
  let base = 0;
  for (let i = before.length - 1; i >= 0; i--) { if (LINE_BREAK_RE.test(before[i])) { base = i + 1; break; } }
  const toks = [];
  const re = /\S+/g;
  re.lastIndex = base;
  let t;
  while ((t = re.exec(before)) !== null) toks.push({ text: t[0], start: t.index });
  if (!toks.length) return { lead: 0, soft: false, prev: "" };
  let lead = toks[0].start, soft = false, prev = "";
  for (let i = toks.length - 2; i >= 0; i--) {
    const kind = sentenceEnd(toks[i].text, toks[i + 1].text, before.slice(toks[i + 1].start));
    if (kind) { lead = toks[i + 1].start; soft = kind === "soft"; prev = soft ? toks[i].text : ""; break; }
  }
  for (;;) {
    const sm = SIGNAL_RE.exec(before.slice(lead) + " ");
    if (!sm || lead + sm[0].length >= before.length) break;
    lead += sm[0].length;
    soft = false; prev = "";
  }
  return { lead, soft, prev };
}

function onlyAbbreviations(party) {
  const toks = String(party || "").trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return false;
  if (toks.every((x) => INITIALS_RE.test(x.replace(/,$/, "")))) return false;
  return toks.every((x) => isAbbrevWord(x) || LINK_WORD_RE.test(x));
}

function endsInAbbreviation(name) {
  const toks = String(name || "").split(" ").filter(Boolean);
  if (!toks.length) return false;
  const last = toks[toks.length - 1];
  if (!isAbbrevWord(last)) return false;
  if (/^[A-Z]\.$/.test(last)) return false;
  if (STREET_END_RE.test(last)) return false;
  if (toks.every((x) => INITIALS_RE.test(x) || /^(?:&|and)$/i.test(x))) return false;
  return true;
}

function isCommon(p) { return COMMON_RE.test(String(p || "").trim()); }

const PROSE_RE = /\b(?:back|held|said|noted|see|that|this|which|also|further|therefore|thus|here|where|when|court|holding|reasoning|decision|opinion)\b/i;

const GENERIC_NAME_RE = /^(?:st|ave|av|rd|blvd|ln|dr|ct|pl|hwy|co|corp|inc|ltd|llc|l\.?p|l\.?l\.?p|p\.?c|assoc|holdings?|partners?|realty|properties|property|mgmt|management|group|enters?|enterprises?)\.?$/i;

function chooseShortName(caseName) {

  const capM = String(caseName || "").match(CAPTION_LEAD_RE);
  if (capM) {
    const lead = capM[0].trim();
    const body = cleanParty(String(caseName).slice(capM[0].length).trim());
    if (!body) return { name: cleanParty(caseName) || caseName, uncertain: true };
    const words = body.split(/\s+/).filter(Boolean);
    if (words.length <= 3) return { name: lead + " " + body, uncertain: false };

    const firstSide = body.split(/\s+v\.?\s+/i)[0].split(/\s+/).filter(Boolean);
    const kept = firstSide.slice(0, 3);
    while (kept.length > 1 && LINK_WORD_RE.test(kept[kept.length - 1])) kept.pop();
    return { name: lead + " " + kept.join(" ").replace(/[,;]+$/, ""), uncertain: true };
  }
  const parts = String(caseName || "").split(/\s+v\.?\s+/i);
  if (parts.length < 2) return { name: cleanParty(caseName) || caseName, uncertain: true };
  const a = cleanParty(parts[0]);
  const b = cleanParty(parts[1]);
  const aCommon = isCommon(parts[0]);
  const bCommon = isCommon(parts[1]);
  let chosen, uncertain;
  if (aCommon && !bCommon) { chosen = b || a; uncertain = false; }
  else if (!aCommon && bCommon) { chosen = a || b; uncertain = false; }
  else if (aCommon && bCommon) { chosen = a || b; uncertain = true; }
  else { chosen = a; uncertain = false; }

  if (PROSE_RE.test(chosen)) uncertain = true;

  if (GENERIC_NAME_RE.test(chosen.trim())) {
    const other = (chosen === a) ? b : a;
    if (other && !GENERIC_NAME_RE.test(other.trim()) && !isCommon(other) && !PROSE_RE.test(other)) {
      chosen = other;
    }
    uncertain = true;
  }

  if (!chosen) return { name: cleanParty(caseName) || String(caseName || "").trim(), uncertain: true };
  return { name: chosen, uncertain };
}

function convertToShortForm(text, opts = {}) {
  const idEnabled = opts.id !== false;
  const src = sanitizeCiteDashes(String(text || ""));
  const re = buildCitationRegex();
  const found = [];

  const nameFrom = (start, end) => {
    const nm = src.slice(start, end).match(/^([\s\S]*?\sv\.?\s[\s\S]*?)\s*,\s*\d/i);
    return nm ? nm[1].replace(/\s+/g, " ").trim() : "";
  };
  let m;
  while ((m = re.exec(src)) !== null) {
    const full = m[0];
    const canon = canonicalize(full);
    if (canon.length < 5) continue;
    const sp = splitCaseName(canon);
    const caseName = sp.name.replace(/,\s*$/, "").trim();
    const coreM = sp.rest.match(/^(\d+)\s+(.+?)\s+(\d+)\b/);

    if (!coreM || !(/\sv\.?\s/i.test(caseName) || CAPTION_LEAD_RE.test(caseName))) continue;
    const vol = coreM[1];
    const reporter = coreM[2].trim();
    const page = coreM[3];
    const key = vol + "|" + reporter.toLowerCase().replace(/[^a-z0-9]/g, "") + "|" + page;

    let pin = "";
    const pm = full.match(new RegExp(esc(vol) + "\\s+" + esc(reporter) + "\\s+" + esc(page) + "\\s*,\\s*(\\d+(?:\\s*[\\-\\u2013]\\s*\\d+)?)"));
    if (pm) pin = pm[1].replace(/\s/g, "");

    let end = m.index + full.length;
    const tail = src.slice(end);
    const tm = tail.match(/^\s*(?:,\s*(\d+(?:\s*[\-–]\s*\d+)?))?\s*\([^)]*\d{4}\)/);
    if (tm) { if (!pin && tm[1]) pin = tm[1].replace(/\s/g, ""); end += tm[0].length; }

    let lead = 0, soft = false, prev = "";
    const span = src.slice(m.index, end);
    const vPos = span.search(/\sv\.?\s/i);
    if (vPos > 0) {
      const fp = firstPartyStart(span.slice(0, vPos));
      lead = fp.lead; soft = fp.soft; prev = fp.prev;
    }
    const realStart = m.index + lead;

    const cn = nameFrom(realStart, end) || caseName;

    const vAt = vPos > 0 ? m.index + vPos : -1;
    const first = vAt > 0 ? src.slice(realStart, vAt).replace(/\s+/g, " ").trim() : "";

    found.push({ index: realStart, end, caseName: cn, soft, prev, first, vAt, moved: false, vol, reporter, page, pin, key });
  }

  const byKey = new Map();
  for (const c of found) { if (c.vAt > 0) { if (!byKey.has(c.key)) byKey.set(c.key, []); byKey.get(c.key).push(c); } }
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    const shortest = group.reduce((a, b) => (b.first.length < a.first.length ? b : a));
    const n = shortest.first.split(" ").length;
    for (const c of group) {
      if (!shortest.first || c.first === shortest.first || !c.first.endsWith(" " + shortest.first)) continue;
      const toks = [];
      const tre = /\S+/g;
      const raw = src.slice(c.index, c.vAt);
      let t;
      while ((t = tre.exec(raw)) !== null) toks.push({ text: t[0], start: t.index });
      if (toks.length <= n || !WORD_PERIOD_RE.test(toks[toks.length - n - 1].text)) continue;
      c.index += toks[toks.length - n].start;
      c.first = shortest.first; c.soft = true; c.moved = true; c.prev = toks[toks.length - n - 1].text;
      c.caseName = nameFrom(c.index, c.end) || c.caseName;
    }
  }

  let others = [];
  try { others = scanAuthoritySpans(src); } catch (_) { others = []; }
  const authorityBetween = (from, to) => others.some((s) => s.start >= from && s.end <= to);

  const starts = new Map();
  for (const c of found) {
    const k = c.key + "\n" + c.caseName;
    if (!starts.has(k)) starts.set(k, new Set());
    starts.get(k).add(c.soft ? c.prev : "");
  }
  const inDoubt = (c) => {
    if (!c.soft || isCommon(c.first)) return false;
    if (c.moved) return true;
    const seenAfter = starts.get(c.key + "\n" + c.caseName);
    return !(seenAfter.has("") || seenAfter.size > 1);
  };

  const seen = new Set();
  const changes = [];
  const uncertain = [];
  const replacements = [];
  let prevKey = null;
  let prevEnd = -1;

  for (const c of found) {
    if (!seen.has(c.key)) { seen.add(c.key); prevKey = c.key; prevEnd = parentheticalsEnd(src, c.end); continue; }

    let shortText, nameSpan, isId = false, unc = false;
    const idOk = idEnabled && prevKey === c.key && !(prevEnd >= 0 && authorityBetween(prevEnd, c.index));
    if (idOk) {
      isId = true;
      shortText = "Id." + (c.pin ? " at " + c.pin : "");
      nameSpan = c.pin ? "Id." : "Id.";
    } else {

      const ov = opts.shortNameOverride && opts.shortNameOverride[c.caseName];
      const doubt = inDoubt(c);
      let name;
      if (doubt) {
        name = cleanParty(c.first);
        unc = endsInAbbreviation(name) || onlyAbbreviations(c.first) || GENERIC_NAME_RE.test(name) || PROSE_RE.test(name);
      }
      else if (ov) { name = ov; unc = false; }
      else { const sn = chooseShortName(c.caseName); name = sn.name; unc = sn.uncertain; }
      name = String(name || "").replace(/\s+/g, " ").trim().replace(/[,;\s]+$/, "");

      if (!name) { prevKey = c.key; prevEnd = parentheticalsEnd(src, c.end); continue; }
      nameSpan = name;
      shortText = name + ", " + c.vol + " " + c.reporter + (c.pin ? " at " + c.pin : "");

      if (unc && !doubt) uncertain.push({ index: c.index, end: c.end, caseName: c.caseName, vol: c.vol, reporter: c.reporter, page: c.page, pin: c.pin });
    }

    if (shortText.endsWith(".") && src[c.end] === ".") { c.end = c.end + 1; }

    const from = src.slice(c.index, c.end);
    replacements.push({ start: c.index, end: c.end, text: shortText, nameSpan, isId, uncertain: unc, from });
    changes.push({ from, to: shortText, uncertain: unc });
    prevKey = c.key;
    prevEnd = parentheticalsEnd(src, c.end);
  }

  let out = src;
  for (let i = replacements.length - 1; i >= 0; i--) out = out.slice(0, replacements[i].start) + replacements[i].text + out.slice(replacements[i].end);
  return { text: out, changes, replacements, uncertain };
}

module.exports = { convertToShortForm, chooseShortName };

  });
  def("ny-cite-form", function (module, exports, require) {
"use strict";
const { sanitizeCiteDashes } = require("./citations");

function unwrap(original, text) {
  const m = /^([^()]*?)\s*\((\d+\s[^()]*\])(\)?)$/.exec(original);
  if (!m || !/\sv\.?\s|\bMatter of\b|\bIn re\b/.test(" " + m[1])) return null;
  const whole = m[3] ? original : original + ")";
  const flat = (x) => sanitizeCiteDashes(String(x || "")).replace(/\s+/g, " ").replace(/\s+,/g, ",");
  if (!flat(text).includes(flat(whole))) return null;
  return { original: whole, comma: m[1] + ", " + m[2] };
}

function nyForm(original, text, canonOf) {
  const u = unwrap(original, text);
  const from = u ? u.comma : original;
  return { original: u ? u.original : original, suggested: String(canonOf(from) || "").trim() };
}

module.exports = { nyForm };

  });
  def("toa-mark", function (module, exports, require) {

const { sanitizeCiteDashes, splitCaseName, extractCaseCitations, stripToaPincites } = require("./citations");
const { extractStatutes, extractCourtRules } = require("./statutes");
const { chooseShortName } = require("./shortform");

function _escapeRe(s) { return String(s == null ? "" : s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function caseShortFormMatchers(caseItem) {
  const res = [];
  try {
    const canonical = caseItem.canonical || caseItem.displayText || "";
    const { name, rest } = splitCaseName(canonical);

    const vr = String(rest || "").match(/^(\d+\s+[A-Z][A-Za-z0-9.'’ ]*?)\s+\d+(?![0-9]*[a-z])/);
    const volReporter = vr ? vr[1].trim() : "";
    if (volReporter) {

      res.push(new RegExp(_escapeRe(volReporter) + "\\s+at\\s+\\d"));
    }

    const seenVr = new Set([volReporter]);
    for (const core of (Array.isArray(caseItem.cores) ? caseItem.cores : [])) {
      const cm = String(core == null ? "" : core).match(/^(\d+\s+[A-Za-z][A-Za-z0-9.'’ ]*?)\s+\d+$/);
      const vr2 = cm ? cm[1].trim() : "";
      if (!vr2 || seenVr.has(vr2)) continue;
      seenVr.add(vr2);
      res.push(new RegExp(_escapeRe(vr2) + "\\s+at\\s+\\d"));
    }
    const short = chooseShortName(name || canonical);
    const shortName = short && short.name ? short.name.trim() : "";

    if (shortName && shortName.length >= 3 && short && !short.uncertain) {
      const sn = _escapeRe(shortName);

      res.push(new RegExp("\\b" + sn + ",?\\s+supra\\b"));

      res.push(new RegExp("\\b" + sn + ",?\\s+(?:\\d+\\s+[A-Z][A-Za-z0-9.'’ ]*?\\s+)?at\\s+\\d"));
    }
  } catch (_) {}
  return res;
}

const _VIS_RE = /<mc:Fallback\b[\s\S]*?<\/mc:Fallback>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr)\b[^>]*\/>|<w:noBreakHyphen\b[^>]*\/>|<\/?w:p\b[^>]*>|<\/?(?:w:drawing|w:pict|w:object|mc:AlternateContent|w:txbxContent)\b[^>]*>/g;
function _visibleText(pXml) {
  const s = String(pXml == null ? "" : pXml);
  let out = "";
  let m;
  _VIS_RE.lastIndex = 0;
  while ((m = _VIS_RE.exec(s)) !== null) {
    if (m[1] !== undefined) out += m[1];
    else if (m[0].startsWith("<w:noBreakHyphen")) out += "-";
    else if (!m[0].startsWith("<mc:Fallback")) out += " ";
  }
  return out;
}

const _stripSubs = (s) => String(s == null ? "" : s).replace(/(?:\s*[([][A-Za-z0-9]+[)\]])+\s*$/, "").trim();

function _lawKey(s) { return _stripSubs(s).toLowerCase().replace(/§/g, " ").replace(/([a-z])\./g, "$1").replace(/\s+/g, ""); }

function _caseRest(s) {
  const full = stripToaPincites(String(s == null ? "" : s)).replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
  let rest = "";
  try { rest = String((splitCaseName(full) || {}).rest || ""); } catch (_) { rest = ""; }
  return { full, rest };
}

const _CORE_RE = /(\d+)\s+([A-Za-z][A-Za-z0-9.'’& ]*?)\s+(\d+)(?![\da-z])/;
const _CORE_FIRST_RE = new RegExp("^" + _CORE_RE.source);

const _coreKey = (vol, reporter, page) => vol + "|" + String(reporter).toLowerCase().replace(/[\s.'’]+/g, "") + "|" + page;
function _caseKey(s) {
  const { full, rest } = _caseRest(s);
  const m = rest.match(_CORE_FIRST_RE);
  if (m) return "cite:" + _coreKey(m[1], m[2], m[3]);
  return full.toLowerCase();
}

function _splitTail(s) {
  const str = String(s == null ? "" : s);
  const m = str.match(/^([\s\S]*?)((?:\s*\([^()]*\))+)\s*$/);
  if (m) return { head: m[1].replace(/[\s,]+$/, ""), tail: m[2] };
  return { head: str.replace(/[\s,]+$/, ""), tail: "" };
}

function _caseCores(s) {
  const head = _splitTail(_caseRest(s).rest).head;
  const out = [];
  const seen = new Set();
  const re = new RegExp(_CORE_RE.source, "g");
  let m;
  while ((m = re.exec(head)) !== null) {
    const key = _coreKey(m[1], m[2], m[3]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text: m[1] + " " + m[2] + " " + m[3], key });
  }
  return out;
}

function _caseCore(s) { const c = _caseCores(s); return c.length ? c[0].text : ""; }

const _newItem = (kind, key) => ({ kind, key, canonical: "", matchText: "", matchTexts: [], altTexts: [], forms: new Map(), paras: [], headingParas: [], formsAt: new Map() });

const _idOfKey = (caseIds, key) => {
  if (!caseIds || typeof caseIds !== "object" || !Object.prototype.hasOwnProperty.call(caseIds, key)) return "";
  const v = caseIds[key];
  return v == null ? "" : String(v).trim();
};
function _mergeCaseInto(kept, other) {
  const uniq = (into, list) => { for (const v of (list || [])) if (into.indexOf(v) < 0) into.push(v); return into; };
  const byIndex = (a, b) => a - b;
  kept.paras = uniq(kept.paras.slice(), other.paras).sort(byIndex);
  kept.headingParas = uniq(kept.headingParas.slice(), other.headingParas).sort(byIndex);
  for (const [i, forms] of (other.formsAt || new Map())) kept.formsAt.set(i, uniq((kept.formsAt.get(i) || []).slice(), forms));
  uniq(kept.matchTexts, other.matchTexts);
  uniq(kept.altTexts, other.altTexts);
  for (const [fk, f] of (other.forms || new Map())) if (!kept.forms.has(fk)) kept.forms.set(fk, f);
  kept.keys = uniq(kept.keys || [kept.key], other.keys || [other.key]);
  const have = new Set(_caseCores(kept.canonical).map((c) => c.key));
  const add = [];
  for (const c of _caseCores(other.canonical)) { if (!have.has(c.key)) { have.add(c.key); add.push(c.text); } }
  if (add.length) {
    const { head, tail } = _splitTail(kept.canonical);
    kept.canonical = head + ", " + add.join(", ") + tail;
  }
  kept.cores = _caseCores(kept.canonical).map((c) => c.text);
  return kept;
}

function _mergeCasesById(cases, caseIds, perPara) {
  if (!caseIds || typeof caseIds !== "object") return cases;
  const HEADING_ONLY = 1e9;

  const voiced = (it) => { for (const f of it.forms.values()) if (f.body > 0) return 0; return 1; };
  const first = (it) => it.paras.length ? it.paras[0] : HEADING_ONLY + (it.headingParas.length ? it.headingParas[0] : HEADING_ONLY);
  const before = (a, b) => (voiced(a) - voiced(b)) || (first(a) - first(b));
  const groups = new Map();
  for (const it of cases) {
    const id = _idOfKey(caseIds, it.key);
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(it);
  }
  const into = new Map();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const ordered = members.slice().sort(before);
    const kept = ordered[0];
    for (let i = 1; i < ordered.length; i++) { _mergeCaseInto(kept, ordered[i]); into.set(ordered[i], kept); }
  }
  if (!into.size) return cases;
  for (let i = 0; i < (perPara || []).length; i++) {
    const list = perPara[i];
    if (!list || !list.length) continue;
    const out = [];
    for (const it of list) { const k = into.get(it) || it; if (out.indexOf(k) < 0) out.push(k); }
    perPara[i] = out;
  }
  return cases.filter((it) => !into.has(it));
}

function _sectionOf(s) {
  const words = _stripSubs(s).toLowerCase().split(/\s+/).filter((w) => /\d/.test(w));
  return words.length ? words[words.length - 1].replace(/[.,;:]+$/, "") : "";
}
function collectAuthorities(paras, opts) {
  const kinds = { case: new Map(), statute: new Map(), rule: new Map() };
  const perPara = [];
  (Array.isArray(paras) ? paras : []).forEach((p, i) => {
    perPara[i] = [];
    if (!p || p.skip) return;
    const t = String(p.text == null ? "" : p.text);
    if (!t.trim()) return;
    const heading = !!p.heading;
    let cases = [], statutes = [], rules = [];
    try { const r = extractCaseCitations(t, 1); cases = (r && r.citations) || []; } catch (_) {}
    try { const r = extractStatutes(t, 1); statutes = (r && r.statutes) || []; } catch (_) {}
    try { const r = extractCourtRules(t, 1); rules = (r && r.rules) || []; } catch (_) {}

    const letters = t.replace(/[^A-Za-z]/g, "");
    let residue = t;
    for (const x of [].concat(cases, statutes, rules)) {
      if (!x) continue;
      for (const s of [x.matchText, x.canonical].concat(Array.isArray(x.altTexts) ? x.altTexts : [])) {
        const v = String(s == null ? "" : s);
        if (v) residue = residue.split(v).join(" ");
      }
    }

    for (const x of cases) {
      const lead = String((x && (x.matchText || x.canonical)) || "").match(/^(?:[^a-z\s]+\s+)*/);
      if (lead && lead[0]) residue += " " + lead[0];
    }
    const outside = residue.replace(/[^A-Za-z]/g, "");
    const capsLine = (letters.length >= 12 && letters === letters.toUpperCase()) || (outside.length >= 8 && outside === outside.toUpperCase());
    const plainVoice = !heading && !capsLine;
    const take = (kind, list, keyOf) => {
      for (const x of list || []) {
        if (!x || !x.canonical) continue;
        const key = keyOf(x.canonical);
        if (!key) continue;
        let it = kinds[kind].get(key);
        if (!it) {
          it = _newItem(kind, key);
          kinds[kind].set(key, it);
        }

        const fk = String(x.canonical).toLowerCase();
        const f = it.forms.get(fk) || { n: 0, body: 0, first: i, x, canon: x.canonical, fromBody: false };
        f.n++;
        if (plainVoice) { f.body++; if (!f.fromBody) { f.x = x; f.canon = x.canonical; f.fromBody = true; } }
        it.forms.set(fk, f);
        const mt = String(x.matchText || x.canonical);
        if (it.matchTexts.indexOf(mt) < 0) it.matchTexts.push(mt);

        const here = it.formsAt.get(i) || [];
        for (const f of [mt].concat(Array.isArray(x.altTexts) ? x.altTexts : [], [x.canonical])) {
          const v = String(f == null ? "" : f);
          if (v && here.indexOf(v) < 0) here.push(v);
        }
        it.formsAt.set(i, here);
        const where = heading ? it.headingParas : it.paras;
        if (where[where.length - 1] !== i) where.push(i);
        if (perPara[i].indexOf(it) < 0) perPara[i].push(it);
      }
    };
    try { take("case", cases, _caseKey); } catch (_) {}
    try { take("statute", statutes, _lawKey); } catch (_) {}
    try { take("rule", rules, _lawKey); } catch (_) {}
  });

  try {
    const list = Array.isArray(paras) ? paras : [];
    const starts = [];
    let flat = "";
    list.forEach((p) => { starts.push(flat.length); flat += (p && !p.skip ? String(p.text == null ? "" : p.text) : "") + " "; });
    const paraAt = (pos) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; } return lo; };
    if (list.length > 1 && flat.trim()) {
      for (const x of (extractCaseCitations(flat, 1).citations || [])) {
        if (!x || !x.canonical) continue;
        const key = _caseKey(x.canonical);
        const mt = String(x.matchText || "");
        if (!key || !mt || kinds.case.has(key)) continue;

        const found = new RegExp(mt.trim().split(/\s+/).map(_escapeRe).join("\\s+")).exec(flat);
        if (!found) continue;
        const at = found.index, end = at + found[0].length;
        const i0 = paraAt(at), i = paraAt(end - 1);
        if (i0 === i) continue;
        const p = list[i];
        if (!p || p.skip) continue;
        const piece = flat.slice(Math.max(at, starts[i]), end).trim();
        const it = _newItem("case", key);
        kinds.case.set(key, it);
        const heading = !!p.heading;
        it.forms.set(String(x.canonical).toLowerCase(), { n: 1, body: heading ? 0 : 1, first: i, x, canon: x.canonical, fromBody: !heading });
        it.matchTexts.push(piece || mt);
        it.formsAt.set(i, piece ? [piece] : [mt]);
        (heading ? it.headingParas : it.paras).push(i);
        if (perPara[i] && perPara[i].indexOf(it) < 0) perPara[i].push(it);
      }
    }
  } catch (_) {  }

  const finish = (it) => {
    let best = null;
    for (const f of it.forms.values()) {
      const canon = f.canon;
      if (!best) { best = [canon, f]; continue; }
      const b = best[1];
      const better = f.body !== b.body ? f.body > b.body
        : f.n !== b.n ? f.n > b.n
        : /§/.test(canon) !== /§/.test(best[0]) ? /§/.test(canon)
        : f.first < b.first;
      if (better) best = [canon, f];
    }
    const x = best[1].x;
    it.canonical = it.kind === "case" ? best[0] : _stripSubs(best[0]);
    it.displayText = it.kind === "case" ? String(x.displayText || best[0]) : it.canonical;
    it.matchText = it.kind === "case" ? String(x.matchText || best[0]) : _stripSubs(x.matchText || best[0]);
    return it;
  };

  const lawList = (kind) => {
    const all = [...kinds[kind].values()].map(finish);
    const bodySections = new Set(all.filter((it) => it.paras.length).map((it) => _sectionOf(it.canonical)).filter(Boolean));
    return all.filter((it) => it.paras.length || !bodySections.has(_sectionOf(it.canonical)));
  };
  return {
    cases: _mergeCasesById([...kinds.case.values()].map(finish), opts && opts.caseIds, perPara),
    statutes: lawList("statute"),
    rules: lawList("rule"),
    perPara,
  };
}

const _decodeEntities = (s) => s
  .replace(/&apos;/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&amp;/g, "&");

const _normalizeFlat = (s) =>
  sanitizeCiteDashes(_decodeEntities(s))
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",");

function _docxParagraphs(xml) {
  const src = String(xml == null ? "" : xml);
  const flatBody0 = _decodeEntities(src.replace(/<[^>]+>/g, " "));
  const out = { flatBody0, placeholder: _TOA_PLACEHOLDER_RE.test(flatBody0), infos: null, bodyContentStart: 0, bodyCloseIdx: 0, bodyContent: "" };
  if (!out.placeholder) return out;

  const bodyOpen = src.match(/<w:body\b[^>]*>/);
  if (!bodyOpen) return out;
  const bodyContentStart = bodyOpen.index + bodyOpen[0].length;
  const bodyCloseIdx = src.lastIndexOf("</w:body>");
  if (bodyCloseIdx <= bodyContentStart) return out;
  const bodyContent = src.slice(bodyContentStart, bodyCloseIdx);

  const ranges = [];
  const tagRe = /<w:p\b[^>]*\/>|<w:p\b[^>]*>|<\/w:p>/g;
  let depth = 0, topStart = -1, m;
  while ((m = tagRe.exec(bodyContent)) !== null) {
    if (m[0].endsWith("/>") && m[0].startsWith("<w:p")) continue;
    if (m[0] === "</w:p>") {
      depth--;
      if (depth === 0 && topStart >= 0) {
        ranges.push({ start: topStart, end: m.index + m[0].length, closeIdx: m.index });
        topStart = -1;
      } else if (depth < 0) return out;
    } else {
      if (depth === 0) topStart = m.index;
      depth++;
    }
  }
  if (depth !== 0) return out;

  const infos = ranges.map((range) => {
    const paraXml = bodyContent.slice(range.start, range.end);
    const text = _normalizeFlat(_visibleText(paraXml));
    const toc = /<w:pStyle\s+w:val\s*=\s*"TOC/i.test(paraXml);
    const heading = !toc && (/<w:pStyle\s+w:val\s*=\s*"(?:Heading|Title|Subtitle)/i.test(paraXml)
      || /<w:bookmarkStart\b[^>]*\sw:name\s*=\s*"_Toc/.test(paraXml)
      || /<w:instrText[^>]*>\s*TC\s+/i.test(paraXml));
    const placeholder = _TOA_PLACEHOLDER_RE.test(text);
    return { range, paraXml, text, heading, placeholder, skip: toc || placeholder };
  });
  return Object.assign(out, { infos, bodyContentStart, bodyCloseIdx, bodyContent });
}

  function autoMarkCitationsForTOA(xml, opts) {
    try {

      const doc = _docxParagraphs(xml);
      const placeholderRe = _TOA_PLACEHOLDER_RE;
      if (!doc.placeholder) {

        const residual = doc.flatBody0.match(/(\$\{[^}]{0,80}\}|TABLE\s+OF\s+AUTHORITIES)/i);
        if (residual) {
          console.log("[TOA-Static] Placeholder not matched but found similar text:", residual[0].slice(0, 80));
        }
        return xml;
      }

      const { sort: optSort, leader: optLeader, passim: optPassim } = _toaOptions(doc.flatBody0);
      console.log("[TOA-Static] Placeholder found, building TOA");

      if (!doc.infos) return xml;
      const { bodyContentStart, bodyCloseIdx, bodyContent, infos } = doc;

      const collected = collectAuthorities(infos, opts);

      const BOOKMARK_ID_SEED = 10000000;
      const citations = collected.cases;
      const statutes = collected.statutes;
      const courtRules = collected.rules;

      let nextBookmarkId = BOOKMARK_ID_SEED;
      const named = (list, prefix) => { for (const it of list) { it.bookmarkId = nextBookmarkId++; it.bookmarkName = prefix + it.bookmarkId; } };
      named(citations, "TOA_C_"); named(statutes, "TOA_S_"); named(courtRules, "TOA_R_");
      const sortedCitations = citations.slice().sort((a, b) => a.canonical.localeCompare(b.canonical));
      const sortedStatutes = statutes.slice().sort((a, b) => a.canonical.localeCompare(b.canonical));
      const sortedCourtRules = courtRules.slice().sort((a, b) => a.canonical.localeCompare(b.canonical));

      const noAuthorities = citations.length === 0 && statutes.length === 0 && courtRules.length === 0;

      const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      const mutations = [];
      let totalMarks = 0;
      let placeholderHandled = false;

      const allItems = [...citations, ...statutes, ...courtRules];

      for (const c of citations) { c._shortRes = caseShortFormMatchers(c); }

      let lastCited = null;
      for (const item of allItems) {
        item.occurrences = [];

        item.lastSeenParaIdx = -Infinity;
      }

      const OCCURRENCE_GROUP_GAP = 3;

      let placeholderRange = null;
      let placeholderParaXml = null;

      let _headingSkips = 0;
      for (let _paraIdx = 0; _paraIdx < infos.length; _paraIdx++) {
        const info = infos[_paraIdx];
        const range = info.range;
        const paraXml = info.paraXml;

        const paraText = info.text;

        if (!placeholderHandled && placeholderRe.test(paraText)) {

          if (noAuthorities) {
            const cleanedPlaceholderPara = paraXml.replace(
              /(<w:t(?:\s[^>]*)?>)[^<]*(<\/w:t>)/g,
              "$1$2"
            );
            mutations.push({ start: range.start, end: range.end, ins: cleanedPlaceholderPara });
            placeholderHandled = true;
            console.log("[TOA-Static] No authorities found, emitting blank TOA");
            continue;
          }

          placeholderRange = range;
          placeholderParaXml = paraXml;
          continue;
        }

        if (info.skip) continue;
        if (info.heading) { _headingSkips++; continue; }

        const found = collected.perPara[_paraIdx].slice();
        for (const c of citations) {
          if (found.indexOf(c) < 0 && c._shortRes && c._shortRes.some((re) => re.test(paraText))) found.push(c);
        }

        if (found.length === 0) {
          if (lastCited && _ID_RE.test(paraText)) found.push(lastCited);
        }
        if (found.length === 0) continue;

        lastCited = found[found.length - 1];
        const filteredFound = found;
        const bookmarkXmlParts = [];
        let allocatedHere = 0;
        for (const item of filteredFound) {

          if (_paraIdx - item.lastSeenParaIdx < OCCURRENCE_GROUP_GAP) {
            item.lastSeenParaIdx = _paraIdx;
            continue;
          }
          item.lastSeenParaIdx = _paraIdx;
          let occurrence;
          if (item.occurrences.length === 0) {

            item._firstParaIdx = _paraIdx;
            occurrence = { bookmarkId: item.bookmarkId, bookmarkName: item.bookmarkName };
          } else {
            occurrence = {
              bookmarkId: nextBookmarkId++,
              bookmarkName: item.bookmarkName + "_" + (item.occurrences.length + 1),
            };
          }
          item.occurrences.push(occurrence);
          bookmarkXmlParts.push(
            '<w:bookmarkStart w:id="' + occurrence.bookmarkId + '" w:name="' + occurrence.bookmarkName + '"/>'
            + '<w:bookmarkEnd w:id="' + occurrence.bookmarkId + '"/>'
          );
          allocatedHere++;
        }
        if (allocatedHere > 0) {
          mutations.push({ start: range.closeIdx, end: range.closeIdx, ins: bookmarkXmlParts.join("") });
          totalMarks += allocatedHere;
        }
      }

      for (const item of allItems) {
        if (item.occurrences.length || !item.headingParas || !item.headingParas.length) continue;
        const h = item.headingParas[0];
        let j = h + 1;
        while (j < infos.length && (infos[j].heading || infos[j].skip)) j++;
        const at = j < infos.length ? infos[j] : infos[h];
        item._firstParaIdx = h;
        item.occurrences.push({ bookmarkId: item.bookmarkId, bookmarkName: item.bookmarkName });
        mutations.push({ start: at.range.closeIdx, end: at.range.closeIdx,
          ins: '<w:bookmarkStart w:id="' + item.bookmarkId + '" w:name="' + item.bookmarkName + '"/><w:bookmarkEnd w:id="' + item.bookmarkId + '"/>' });
        totalMarks++;
      }

      if (placeholderRange && !placeholderHandled) {

        const pageHeaderPara = _toaPageHeaderXml();

        const toaCiteStyle = _toaCiteStyle(opts, xml);
        const sectionHeader = _toaSectionHeaderXml;

        const pageRefField = (bookmarkName) =>
          '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
          + '<w:r><w:instrText xml:space="preserve"> PAGEREF ' + bookmarkName + ' \\h </w:instrText></w:r>'
          + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
          + '<w:r><w:t>1</w:t></w:r>'
          + '<w:r><w:fldChar w:fldCharType="end"/></w:r>';

        const PASSIM_THRESHOLD = optPassim;
        const tabAndPageRefs = (item) => {
          const occs = item.occurrences || [];
          if (occs.length === 0) {

            return '<w:r><w:tab/></w:r><w:r><w:t>, </w:t></w:r>';
          }
          if (occs.length > PASSIM_THRESHOLD) {

            return '<w:r><w:tab/></w:r>'
              + '<w:hyperlink w:anchor="' + occs[0].bookmarkName + '">'
              + '<w:r><w:rPr><w:i/></w:rPr><w:t>passim</w:t></w:r>'
              + '</w:hyperlink>';
          }
          let parts = '<w:r><w:tab/></w:r>' + pageRefField(occs[0].bookmarkName);
          for (let i = 1; i < occs.length; i++) {
            parts += '<w:r><w:t xml:space="preserve">, </w:t></w:r>' + pageRefField(occs[i].bookmarkName);
          }
          return parts;
        };

        const usedCitations  = sortedCitations.filter(c => c.occurrences && c.occurrences.length > 0);
        const usedStatutes   = sortedStatutes.filter(s => s.occurrences && s.occurrences.length > 0);
        const usedCourtRules = sortedCourtRules.filter(r => r.occurrences && r.occurrences.length > 0);

        if (optSort === "appearance") {
          const byAppear = (a, b) => (a._firstParaIdx == null ? 1e9 : a._firstParaIdx) - (b._firstParaIdx == null ? 1e9 : b._firstParaIdx);
          usedCitations.sort(byAppear); usedStatutes.sort(byAppear); usedCourtRules.sort(byAppear);
        }

        const caseEntryParas = usedCitations.map((c, ci) => {

          const { name, rest } = splitCaseName(stripToaPincites(c.canonical || c.displayText));
          return _toaCaseEntryXml(name, rest, optLeader, tabAndPageRefs(c), ci > 0, toaCiteStyle);
        }).join("");
        const casesSection = usedCitations.length === 0 ? "" :
          sectionHeader("Cases") + caseEntryParas;

        const flatEntryPara = (item) => _toaFlatEntryXml(item.canonical, optLeader, tabAndPageRefs(item));

        const statuteEntryParas = usedStatutes.map(flatEntryPara).join("");
        const statutesSection = usedStatutes.length === 0 ? "" :
          sectionHeader("Statutes") + statuteEntryParas;

        const ruleEntryParas = usedCourtRules.map(flatEntryPara).join("");
        const courtRulesSection = usedCourtRules.length === 0 ? "" :
          sectionHeader("Court Rules") + ruleEntryParas;

        const cleanedPlaceholderPara = placeholderParaXml.replace(
          /(<w:t(?:\s[^>]*)?>)[^<]*(<\/w:t>)/g,
          "$1$2"
        );

        const toaXml = _toaApplyLook(pageHeaderPara + [casesSection, statutesSection, courtRulesSection].filter(Boolean).join(_toaGapXml()), _toaLook(placeholderParaXml)) + cleanedPlaceholderPara;
        mutations.push({ start: placeholderRange.start, end: placeholderRange.end, ins: toaXml });
        placeholderHandled = true;
      }

      if (mutations.length === 0) return xml;

      mutations.sort((a, b) => b.start - a.start);
      let newBody = bodyContent;
      for (const mu of mutations) {
        newBody = newBody.slice(0, mu.start) + mu.ins + newBody.slice(mu.end);
      }

      const totalOccs = (arr) => arr.reduce((n, x) => n + (x.occurrences ? x.occurrences.length : 0), 0);
      console.log("[TOA-Static]",
        citations.length, "unique cases (" + totalOccs(citations) + " occurrences),",
        statutes.length, "unique statutes (" + totalOccs(statutes) + " occurrences),",
        courtRules.length, "unique court rules (" + totalOccs(courtRules) + " occurrences),",
        totalMarks, "bookmarks placed,",
        _headingSkips, "heading paragraph(s) skipped",
        placeholderHandled ? "+ static TOA inserted at placeholder" : "(no placeholder found)");

      const allOccNames = [];
      for (const item of allItems) {
        for (const occ of (item.occurrences || [])) {
          allOccNames.push(occ.bookmarkName);
        }
      }
      const notInBody = allOccNames.filter(name => !newBody.includes('w:name="' + name + '"'));
      console.log("[TOA-Static] post-mutation XML check:",
        allOccNames.length, "bookmark name(s) allocated,",
        notInBody.length, "missing from body XML" +
          (notInBody.length > 0 ? " (" + notInBody.join(", ") + ")" : ""));

      const orphans = allItems.filter((x) => !x.occurrences || x.occurrences.length === 0);
      if (orphans.length > 0) {
        console.warn("[TOA-Static] " + orphans.length + " authorit" + (orphans.length === 1 ? "y" : "ies") +
          " extracted but no body paragraph contained them, they will be omitted from the TOA. " +
          "First few:",
          orphans.slice(0, 5).map((x) => x.canonical || x.matchText).join(" | "));
      }
      let outXml = xml.slice(0, bodyContentStart) + newBody + xml.slice(bodyCloseIdx);

      outXml = outXml.replace(/<w:fldChar\s+[^>]*w:fldCharType="begin"[^>]*\/?>/g, (fldChar, offset) => {
        if (!/w:dirty\s*=\s*"true"/.test(fldChar)) return fldChar;

        const lookahead = outXml.slice(offset + fldChar.length, offset + fldChar.length + 800);
        const instrMatch = lookahead.match(/<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/);
        if (!instrMatch) return fldChar;

        if (!/^\s*TOC\b/i.test(instrMatch[1].trim())) return fldChar;
        return fldChar.replace(/\s+w:dirty\s*=\s*"true"/, "");
      });

      return outXml;
    } catch (err) {
      console.error("[TOA-Static] Error, returning original XML:", err.message);
      return xml;
    }
  }

const _textNorm = (s) => sanitizeCiteDashes(String(s == null ? "" : s)
  .replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))
  .replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
function _textParagraphs(text) {
  return String(text == null ? "" : text).split(/\r\n|\r|\n/).map((t) => ({ text: _textNorm(t) }));
}

function _textAuthorities(text, opts) {
  const lines = _textParagraphs(text);
  const collected = collectAuthorities(lines, opts);
  const caseIds = opts && opts.caseIds && typeof opts.caseIds === "object" ? opts.caseIds : null;
  const inOneLine = (span) => !!span && lines.some((l) => l.text.includes(span));
  try {
    const flatText = _textNorm(lines.map((l) => l.text).join(" "));
    const haveCase = new Set();
    const byId = new Map();
    for (const c of collected.cases) {
      for (const k of (c.keys || [c.key])) haveCase.add(k);
      const id = _idOfKey(caseIds, c.key);
      if (id && !byId.has(id)) byId.set(id, c);
    }
    for (const c of (extractCaseCitations(flatText, 1).citations || [])) {
      const k = _caseKey(c.canonical);
      if (!c.canonical || haveCase.has(k) || inOneLine(String(c.matchText || ""))) continue;
      haveCase.add(k);
      const it = _newItem("case", k);
      it.canonical = c.canonical;
      it.displayText = c.displayText || c.canonical;
      it.matchText = c.matchText || c.canonical;
      it.matchTexts = [c.matchText || c.canonical];
      const id = _idOfKey(caseIds, k);
      const kept = id ? byId.get(id) : null;
      if (kept) { _mergeCaseInto(kept, it); continue; }
      if (id) byId.set(id, it);
      collected.cases.push(it);
    }
    const addLaw = (list, into) => {
      const have = new Set(into.map((it) => it.key)), secs = new Set(into.map((it) => _sectionOf(it.canonical)).filter(Boolean));
      for (const x of list || []) {
        const k = _lawKey(x.canonical);
        if (!x.canonical || have.has(k) || secs.has(_sectionOf(x.canonical)) || inOneLine(String(x.matchText || ""))) continue;
        have.add(k);
        into.push({ kind: "law", key: k, canonical: _stripSubs(x.canonical), matchText: _stripSubs(x.matchText || x.canonical), matchTexts: [String(x.matchText || x.canonical)] });
      }
    };
    addLaw(extractStatutes(flatText, 1).statutes, collected.statutes);
    addLaw(extractCourtRules(flatText, 1).rules, collected.rules);
  } catch (_) {  }
  return collected;
}

function extractToaEntries(text, opts) {
  const result = { cases: [], statutes: [], rules: [] };
  try {
    const collected = _textAuthorities(text, opts);

    collected.cases.slice().sort((a, b) => a.canonical.localeCompare(b.canonical)).forEach((c) => {

      const short = String(splitCaseName(c.canonical).name || c.canonical).replace(/,\s*$/, "").trim();
      if (short.length < 4) return;

      const shorts = [short];
      for (const core of (Array.isArray(c.cores) ? c.cores : [])) if (core && shorts.indexOf(core) < 0) shorts.push(core);

      result.cases.push({ shorts, long: stripToaPincites(c.canonical || c.displayText), canonical: c.canonical, category: 1 });
    });

    const group = (items, category, into) => {
      items.slice().sort((a, b) => a.canonical.localeCompare(b.canonical)).forEach((it) => {
        const shorts = [];
        for (const f of it.matchTexts) { const t = _stripSubs(f); if (t.length >= 3 && shorts.indexOf(t) === -1) shorts.push(t); }
        if (!shorts.length) return;
        into.push({ shorts, long: it.canonical, canonical: it.canonical, category });
      });
    };
    group(collected.statutes, 2, result.statutes);
    group(collected.rules, 4, result.rules);
  } catch (_) {  }
  return result;
}

const _toaEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const _TOA_LOOK_TAGS = ["rFonts", "color", "kern", "sz", "szCs", "lang"];
function _toaLook(paraXml) {
  const p = String(paraXml || "");
  const pPr = (p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0].replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g, "").replace(/<w:pPrChange\b[\s\S]*?<\/w:pPrChange>/g, "");
  const style = (pPr.match(/<w:pStyle\b[^>]*\/>/) || [""])[0];
  const markRPr = (pPr.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/) || ["", ""])[1];

  const body = p.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, "");
  let runRPr = "";
  for (const m of body.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)) {
    if (!/<w:t\b[^>]*>[^<]/.test(m[1])) continue;
    runRPr = (m[1].match(/^\s*<w:rPr>([\s\S]*?)<\/w:rPr>/) || ["", ""])[1];
    break;
  }
  const pick = (rPr) => {
    const out = {};
    for (const tag of _TOA_LOOK_TAGS) { const m = rPr.match(new RegExp("<w:" + tag + "(?=[\\s/>])[^>]*/>")); if (m) out[tag] = m[0]; }
    return out;
  };
  const props = Object.assign(pick(markRPr), pick(runRPr));
  return { style, props };
}

function _toaApplyLook(xml, look) {
  if (!look || (!look.style && !Object.keys(look.props).length)) return xml;
  const addProps = (inner) => {
    let first = "", last = "";
    for (const tag of _TOA_LOOK_TAGS) {
      if (!look.props[tag] || new RegExp("<w:" + tag + "(?=[\\s/>])").test(inner)) continue;
      if (tag === "rFonts") first += look.props[tag]; else last += look.props[tag];
    }
    return first + inner + last;
  };
  const rPrOf = (inner) => { const v = addProps(inner); return v ? "<w:rPr>" + v + "</w:rPr>" : ""; };

  let out = String(xml).replace(/<w:p\b([^>]*?)(\/?)>(?:(<w:pPr>)([\s\S]*?)(<\/w:pPr>))?/g, (all, attrs, selfClose, open, inner) => {
    if (selfClose) return "<w:p" + attrs + "><w:pPr>" + look.style + rPrOf("") + "</w:pPr></w:p>";
    let pPr = inner || "";
    if (look.style && !/<w:pStyle\b/.test(pPr)) pPr = look.style + pPr;
    const m = pPr.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/);
    pPr = m ? pPr.replace(m[0], rPrOf(m[1])) : pPr + rPrOf("");
    return "<w:p" + attrs + ">" + (pPr ? "<w:pPr>" + pPr + "</w:pPr>" : "");
  });

  out = out.replace(/<w:r\b([^>]*?)>(?:<w:rPr>([\s\S]*?)<\/w:rPr>)?/g, (all, attrs, inner) => "<w:r" + attrs + ">" + rPrOf(inner || ""));
  return out;
}
function _toaPageHeaderXml(extra) {
  return '<w:p>'
    + '<w:pPr><w:tabs><w:tab w:val="right" w:pos="9350"/></w:tabs><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr>'
    + (extra || "")
    + '<w:r><w:tab/></w:r>'
    + '<w:r><w:rPr><w:b/></w:rPr><w:t>Page(s)</w:t></w:r>'
    + '</w:p>';
}

function _toaGapXml() {
  return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>';
}
function _toaSectionHeaderXml(label) {
  return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>' + _toaEsc(label) + '</w:t></w:r></w:p>';
}

const _toaNameProps = (citeStyle) => (citeStyle === "nj" ? '<w:u w:val="single"/>' : "<w:i/>");

function _toaCiteStyle(opts, xml) {
  const named = opts && opts.citeStyle;
  if (named === "nj" || named === "ny" || named === "bluebook") return named;
  try { return require("./doc-cite-style").detectDocxNameStyle(xml) || "bluebook"; } catch (_) { return "bluebook"; }
}

const TOA_CASE_GAP = 60;
function _toaCaseEntryXml(name, rest, leader, pagesXml, notFirst, citeStyle) {

  const nm = String(name == null ? "" : name), tail = citeStyle === "nj" ? (/[\s,]+$/.exec(nm) || [""])[0] : "";
  const shown = tail ? nm.slice(0, nm.length - tail.length) : nm;
  return '<w:p>'
    + '<w:pPr>'
    + '<w:tabs><w:tab w:val="right" w:leader="' + leader + '" w:pos="9350"/></w:tabs>'
    + '<w:spacing w:before="' + (notFirst ? TOA_CASE_GAP : 0) + '" w:after="0" w:line="240" w:lineRule="auto"/>'
    + '<w:ind w:left="360" w:hanging="360"/>'
    + '<w:jc w:val="left"/>'
    + '</w:pPr>'
    + '<w:r><w:rPr>' + _toaNameProps(citeStyle) + '</w:rPr><w:t xml:space="preserve">' + _toaEsc(shown) + '</w:t></w:r>'
    + (tail ? '<w:r><w:t xml:space="preserve">' + _toaEsc(tail) + '</w:t></w:r>' : '')
    + (rest
        ? '<w:r><w:br/></w:r>'
          + '<w:r><w:t xml:space="preserve">' + _toaEsc(rest) + '</w:t></w:r>'
        : '')
    + pagesXml
    + '</w:p>';
}

function _toaFlatEntryXml(text, leader, pagesXml) {
  return '<w:p>'
    + '<w:pPr><w:tabs><w:tab w:val="right" w:leader="' + leader + '" w:pos="9350"/></w:tabs><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr>'
    + '<w:r><w:t xml:space="preserve">' + _toaEsc(text) + '</w:t></w:r>'
    + pagesXml
    + '</w:p>';
}
const _TOA_PLACEHOLDER_RE = /\$\{\s*\*?\s*TABLE[\s_]+OF[\s_]+AUTHORITIES\s*(?:::[^}]*)?\s*\}/i;
const _ID_RE = /(^|[\s(“"])(Id|Ibid)\.(\s|,|;|”|"|\)|$)/;

function _toaOptions(text) {
  const o = {};
  const m = String(text || "").match(/\$\{\s*\*?\s*TABLE[\s_]+OF[\s_]+AUTHORITIES\s*::([^}]*)\}/i);
  if (m && m[1]) m[1].split(/[;,]/).forEach((kv) => { const eq = kv.indexOf("="); if (eq > 0) o[kv.slice(0, eq).trim().toLowerCase()] = kv.slice(eq + 1).trim().toLowerCase(); });
  return {
    sort: o.sort === "appearance" ? "appearance" : "alpha",
    leader: o.leader === "none" ? "none" : "dot",
    passim: (o.passim === "off" || o.passim === "0" || o.passim === "no") ? Infinity : (parseInt(o.passim, 10) > 0 ? parseInt(o.passim, 10) : 5),
  };
}

function _pageParagraphs(paras) {
  const norm = (s) => sanitizeCiteDashes(String(s == null ? "" : s)).replace(/\s+/g, " ").replace(/\s+,/g, ",");
  return (Array.isArray(paras) ? paras : []).map((p) => {
    const segs = [];
    let text = "";
    for (const s of (p && Array.isArray(p.segs) ? p.segs : [])) {
      let t = norm(s && s.text);
      if (text.endsWith(" ") && t.startsWith(" ")) t = t.slice(1);
      segs.push({ start: text.length, page: String(s && s.page != null ? s.page : ""), text: t });
      text += t;
    }

    return { segs, text, heading: !!(p && p.heading), skip: !!(p && p.toc) };
  }).filter((p) => p.text.trim());
}

function toaFromPages(paras, opts) {
  const out = { cases: [], statutes: [], rules: [] };
  try {
    const list = _pageParagraphs(paras);
    const pageAtPos = (p, pos) => { let pg = p.segs.length ? p.segs[0].page : ""; for (const s of p.segs) if (s.start <= pos) pg = s.page; return pg; };

    const collected = collectAuthorities(list, opts);
    const citations = collected.cases;
    const statutes = collected.statutes;
    const rules = collected.rules;
    for (const c of citations) c._shortRes = caseShortFormMatchers(c);
    const all = [...citations, ...statutes, ...rules];
    for (const it of all) { it._pages = []; it._first = null; }

    const positions = (it, t, i) => {
      const out = [];
      const needles = (it.formsAt && it.formsAt.get(i)) || it.matchTexts || [it.matchText];

      const whole = (k, n) => {
        const before = k > 0 ? t.charAt(k - 1) : "";
        const after = t.slice(k + n.length, k + n.length + 2);
        return !/[A-Za-z0-9]/.test(before) && !/^[A-Za-z0-9]/.test(after) && !/^[.\-:][A-Za-z0-9]/.test(after);
      };
      for (const needle of needles) {
        if (!needle) continue;
        let k = t.indexOf(needle);
        while (k >= 0) { if (whole(k, needle)) out.push(k); k = t.indexOf(needle, k + 1); }
      }
      for (const re of (it._shortRes || [])) {
        const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
        let m;
        while ((m = g.exec(t)) !== null) { out.push(m.index); if (m[0] === "") g.lastIndex++; }
      }
      return out;
    };
    const ID_ALL = new RegExp(_ID_RE.source, "g");
    const addPage = (it, pg, idx) => { if (pg && !it._pages.includes(pg)) it._pages.push(pg); if (it._first == null) it._first = idx; };
    let lastCited = null, idx = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      idx++;
      if (p.heading || p.skip) continue;
      const kept = collected.perPara[i].slice();
      for (const c of citations) if (kept.indexOf(c) < 0 && c._shortRes.some((re) => re.test(p.text))) kept.push(c);

      const mentions = [];
      for (const it of kept) {
        const at = positions(it, p.text, i);
        if (!at.length) at.push(0);
        for (const pos of at) mentions.push({ pos, it });
      }
      mentions.sort((a, b) => a.pos - b.pos);
      for (const m of mentions) addPage(m.it, pageAtPos(p, m.pos), idx);

      let m2;
      ID_ALL.lastIndex = 0;
      while ((m2 = ID_ALL.exec(p.text)) !== null) {
        const q = m2.index + (m2[1] || "").length;
        let ref = lastCited;
        for (const m of mentions) if (m.pos < q) ref = m.it;
        if (ref) addPage(ref, pageAtPos(p, q), idx);
        if (m2[0] === "") ID_ALL.lastIndex++;
      }
      if (mentions.length) lastCited = mentions[mentions.length - 1].it;
    }

    for (const it of all) {
      if (it._pages.length || !it.headingParas.length) continue;
      const h = it.headingParas[0];
      const at = positions(it, list[h].text, h);
      addPage(it, pageAtPos(list[h], at.length ? Math.min.apply(null, at) : 0), h + 1);
    }
    const used = (arr) => arr.filter((it) => it._pages.length).sort((a, b) => a.canonical.localeCompare(b.canonical));
    out.cases = used(citations).map((c) => {
      const { name, rest } = splitCaseName(stripToaPincites(c.canonical || c.displayText));
      return { name, rest: rest || "", first: c._first, pages: c._pages };
    });
    out.statutes = used(statutes).map((s) => ({ text: s.canonical, first: s._first, pages: s._pages }));
    out.rules = used(rules).map((r) => ({ text: r.canonical, first: r._first, pages: r._pages }));
  } catch (_) {  }
  return out;
}

function toaCaseKeys(input) {
  const out = [];
  try {
    const src = input && typeof input === "object" ? input : {};
    let cases = [];
    if (typeof src.xml === "string") {
      const doc = _docxParagraphs(src.xml);
      if (doc.placeholder && doc.infos) cases = collectAuthorities(doc.infos).cases;
    } else if (Array.isArray(src.paras)) {
      cases = collectAuthorities(_pageParagraphs(src.paras)).cases;
    } else if (src.text != null) {
      cases = _textAuthorities(src.text).cases;
    }
    for (const c of cases) {
      if (!/^cite:/.test(String(c.key == null ? "" : c.key))) continue;
      const cite = _caseCore(c.canonical);
      if (cite) out.push({ key: c.key, cite });
    }
  } catch (_) {  }
  return out;
}

const PAGE_VIEW_TOA_BEGIN = "OpusToaBegin", PAGE_VIEW_TOA_END = "OpusToaEnd";
function applyPageViewToa(xml, toa, opts) {
  try {

    const pRe = /<w:p\b(?:[^>]*[^\/>])?>[\s\S]*?<\/w:p>/g;
    let m, hit = null;
    while ((m = pRe.exec(xml)) !== null) {
      const text = m[0].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
      if (_TOA_PLACEHOLDER_RE.test(text)) { hit = { start: m.index, end: m.index + m[0].length, xml: m[0], text }; break; }
    }
    if (!hit) return xml;
    const opt = _toaOptions(hit.text);
    const bm = (id, name) => '<w:bookmarkStart w:id="' + id + '" w:name="' + name + '"/><w:bookmarkEnd w:id="' + id + '"/>';
    const withBm = (pXml, marks) => pXml.replace(/^(<w:p\b[^>]*>(?:<w:pPr>[\s\S]*?<\/w:pPr>)?)/, "$1" + marks);
    const cleaned = hit.xml.replace(/(<w:t(?:\s[^>]*)?>)[^<]*(<\/w:t>)/g, "$1$2");
    const BEGIN = bm(9999990, PAGE_VIEW_TOA_BEGIN), END = bm(9999991, PAGE_VIEW_TOA_END);
    const t = toa && typeof toa === "object" ? toa : null;
    const groups = t ? [["Cases", t.cases], ["Statutes", t.statutes], ["Court Rules", t.rules]].filter(([, g]) => Array.isArray(g) && g.length) : [];
    if (!groups.length) return xml.slice(0, hit.start) + withBm(cleaned, BEGIN + END) + xml.slice(hit.end);
    const pagesXml = (pages) => {
      const list = Array.isArray(pages) ? pages : [];
      if (list.length > opt.passim) return '<w:r><w:tab/></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>passim</w:t></w:r>';
      return '<w:r><w:tab/></w:r><w:r><w:t xml:space="preserve">' + _toaEsc(list.join(", ")) + '</w:t></w:r>';
    };
    const order = (g) => opt.sort === "appearance" ? g.slice().sort((a, b) => (a.first == null ? 1e9 : a.first) - (b.first == null ? 1e9 : b.first)) : g;
    const citeStyle = opts && opts.citeStyle;
    let body = "";
    for (const [label, g] of groups) {
      if (body) body += _toaGapXml();
      body += _toaSectionHeaderXml(label);
      order(g).forEach((it, ci) => {
        body += label === "Cases" ? _toaCaseEntryXml(it.name || "", it.rest || "", opt.leader, pagesXml(it.pages), ci > 0, citeStyle) : _toaFlatEntryXml(it.text || "", opt.leader, pagesXml(it.pages));
      });
    }
    return xml.slice(0, hit.start) + _toaApplyLook(_toaPageHeaderXml(BEGIN) + body, _toaLook(hit.xml)) + withBm(cleaned, END) + xml.slice(hit.end);
  } catch (_) { return xml; }
}

module.exports = { autoMarkCitationsForTOA, extractToaEntries, toaFromPages, toaCaseKeys, applyPageViewToa, PAGE_VIEW_TOA_BEGIN, PAGE_VIEW_TOA_END, TOA_CASE_GAP };

  });
  def("authority-route", function (module, exports, require) {


"use strict";

const ROUTES = [

  [/\bU\.?\s?S\.?\s*Const\b/i, ["us_constitution"]],
  [/\bN\.?\s?J\.?\s*Const\b/i, ["nj_constitution"]],
  [/\bN\.?\s?Y\.?\s*Const\b/i, ["ny_constitution"]],
  [/\bFla\.?\s*Const\b/i, ["fl_constitution"]],

  [/\bU\.\s?S\.\s?C\.?(?![a-z])|\bUSC\b|\bC\.\s?F\.\s?R\.?(?![a-z])|\bCFR\b|\bFed\.?\s*R\.|\bFRCP\b|\bFRE\b/i, []],

  [/\bN\.?\s?J\.?\s?S\.?\s?A\b|\bN\.?\s?J\.?\s*Stat/i, ["nj_statute"]],
  [/\bN\.?\s?J\.?\s?A\.?\s?C\b|\bN\.?\s?J\.?\s*Admin/i, ["nj_regulation"]],
  [/\bN\.?\s?J\.?\s*(?:Ct\.?|Court)\s*(?:R\b|R\.|Rules?\b)|^\s*(?:R\.|Rules?)\s*\d+[A-Z]?:\d/i, ["nj_court_rule"]],

  [/\bN\.?\s?J\.?\s?R\.?\s?E\b|\bN\.?\s?J\.?\s*(?:R\.?|Rules?)\s*(?:of\s+)?Evid|\bNew\s+Jersey\s+Rules?\s+of\s+Evidence/i, ["nj_court_rule"]],

  [/\bNYCRR\b|\bN\.?\s?Y\.?\s?C\.?\s?R\.?\s?R\b|\bComp\.?\s*Codes\s*R/i, ["ny_regulation"]],

  [/\bFla\.?\s*Stat/i, ["fl_statute"]],
  [/\bFla\.?\s*Admin|\bF\.\s?A\.\s?C\.?(?![a-z])/i, ["fl_regulation"]],
  [/\bFla\.?\s*(?:R\.?|Prob\.?\s*R\.?|Fam\.?\s*L\.?\s*R\.?\s*P\.?)\s/i, ["fl_court_rule"]],

  [/\bIdaho\s+(?:R\.|Crim\.\s*R|App\.\s*R|Juv\.\s*R|Misd\.|Infraction\s+R|Ct\.\s*Admin)|\bI\.\s?R\.\s?(?:C\.\s?P|E|F\.\s?L\.\s?P|S\.\s?C\.\s?A|E\.\s?F\.\s?S|T\.\s?C)\.|\bI\.\s?(?:C|A|J|I|M\.\s?C|C\.\s?A)\.\s?R\.|\bIR(?:CP|FLP)\b/i, ["id_court_rule"]],
  [/\bNev\.\s*(?:R\.|Dist\.\s*Ct\.\s*R|Just\.\s*Ct\.\s*R|Sup\.\s*Ct\.\s*R|Short\s+Trial|Elec\.|Statewide\s+R|Foreclosure)|\bN\.\s?R\.\s?(?:C|A)\.\s?P\.|\bNR(?:CP|AP|CrP)\b|\bJCRCP\b|\bNEFCR\b/i, ["nv_court_rule"]],
  [/\bUtah\s+R\.|\bU\.\s?R\.\s?(?:C|A|J|Cr)\.\s?P\.|\bU\.\s?R\.\s?E\.|\bUR(?:CP|AP|JP|CrP|E)\b/i, ["ut_court_rule"]],
  [/\bW\.?\s?Va\.?\s*(?:R\.|Trial\s+Ct\.\s*R|T\.\s?C\.\s?R|Mag)|\bWVR(?:CP|E|AP|CrP)\b/i, ["wv_court_rule"]],
  [/\bAlaska\s+(?:R\.|Civ\.\s*R|Crim\.\s*R|Dist\.\s*Ct\.\s*R|Adoption\s+R|CINA|Delinquency\s+R|(?:Civil|Criminal|Evidence|Appellate|Probate|Administrative)\s+Rule)/i, ["ak_court_rule"]],
  [/\bN\.\s?D\.\s?R\.\s?(?:Civ|Crim|App|Ev|Juv|Ct)/i, ["nd_court_rule"]],
  [/\bOhio\s+(?:R\.|Civ\.\s*R|Crim\.\s*R|Evid\.\s*R|App\.\s*R|Juv\.\s*R|Traf\.\s*R|Sup\.\s*R)|(?<!Ct\.\s|Ct\.)\b(?:Civ|Crim|Evid|App|Juv|Traf|Sup)\.\s?R\.\s*\d/, ["oh_court_rule"]],
  [/\bR\.\s?I\.\s*(?:R\.|Super\.|Sup\.\s*Ct\.|Fam\.\s*Ct\.|Dist\.\s*Ct\.)|\bSuper\.\s?R\.\s?(?:Civ|Crim)/i, ["ri_court_rule"]],
  [/\bVa\.\s*(?:Sup|S)\.\s*Ct\.\s*R/i, ["va_court_rule"]],
  [/\bWyo\.\s*(?:R\.|Unif\.\s*R)|\bW\.\s?R\.\s?(?:C|Cr|A)\.\s?P\.|\bW\.\s?R\.\s?E\.|\bWR(?:CP|CrP|AP|E)\b/i, ["wy_court_rule"]],
  [/\bIowa\s+(?:R\.|Ct\.\s*R|Court\s+Rule)/i, ["ia_court_rule"]],
  [/\bMe\.\s*R\.|\bM\.\s?R\.\s?(?:Civ|App|Prob|U\.\s?Crim)|\bM\.\s?R\.\s?S\.\s?C\.\s?P/i, ["me_court_rule"]],
  [/\bTex\.\s*R\.|\bT\.\s?R\.\s?(?:C|A)\.\s?P\.|\bT\.\s?R\.\s?E\.|\bTR(?:CP|AP|E)\b/, ["tx_court_rule"]],
  [/\bOr\.\s*(?:R\.|Unif\.\s*Trial)|\bOR(?:CP|AP)\b|\bUTCR\b/, ["or_court_rule"]],
  [/\bAla\.\s*(?:R\.|Small\s+Claims)|\bA\.\s?R\.\s?(?:Civ|Crim|App)\.\s?P\.|\bARCP\b|\bARAP\b/, ["al_court_rule"]],
  [/\bIll\.\s*(?:S(?:up)?\.\s*Ct\.\s*R|R\.\s*Evid)|\bSupreme\s+Court\s+Rule\s+\d/, ["il_court_rule"]],
  [/\bWash\.\s*(?:R\.|Super\.\s*Ct\.|Gen\.\s*R|Juv\.\s*Ct|Ct\.\s*Ltd)|\b(?:CR|CrR|ER|RAP|GR|JuCR|CRLJ|CrRLJ|RALJ|IRLJ)\s+\d/, ["wa_court_rule"]],
  [/\bWis\.\s*(?:Sup\.\s*Ct\.\s*R|SCR)|\bSCR\s+\d+[.:]\d/, ["wi_court_rule"]],
  [/\bNeb\.\s*Ct\.\s*R/, ["ne_court_rule"]],
  [/\bColo\.\s*(?:R\.|RPC\b|App\.\s*R|Mun\.\s*Ct)|\bC\.\s?R\.\s?C\.\s?P\b|\bC\.A\.R\.\s+\d|\bC\.R\.E\.\s+\d|\bCRE\s+\d|\bC\.R\.(?:P\.P|J\.P|M|T\.I)\.\s+\d|\bC\.M\.C\.R\.|(?<!R\.\s|R\.)\bCrim\.\s*P\.\s+\d/, ["co_court_rule"]],
  [/\bKy\.\s*R\.\s*Evid|\bKRE\s+\d|\bK\.R\.E\.\s+\d/, ["ky_court_rule"]],
  [/\bGa\.\s*Ct\.\s*App\.\s*R/, ["ga_court_rule"]],
  [/\bCPLR\b|\bC\.\s?P\.\s?L\.\s?R\b|\bCPL\b|\bN\.?\s?Y\.?\s|\bLaw\s*§|\bLaw\s+\d|\bAct\s*§|\bAct\s+\d|\bBCL\b|\bUCCA\b|\bUDCA\b|\bEPTL\b|\bSCPA\b|\bRPAPL\b|\bGOL\b|\bVTL\b|\bFCA\b|\bDRL\b/, ["ny_statute"]],
];

function kindsForCitation(cite) {
  const s = String(cite || "");
  if (!s.trim()) return null;
  for (const [re, kinds] of ROUTES) if (re.test(s)) return kinds.slice();
  return null;
}

function tablesForCitation(cite, registry) {
  const kinds = kindsForCitation(cite);
  if (kinds === null) return null;
  const REG = registry || require("./corpus-registry.js");
  const byKind = new Map(REG.citeLookupTables().map((c) => [c.kind, c.table]));
  return kinds.map((k) => byKind.get(k)).filter(Boolean);
}

module.exports = { kindsForCitation, tablesForCitation, ROUTES };

  });


  function clean(s) { return String(s == null ? "" : s).replace(/[\u200B-\u200D\uFEFF\u00AD]/g, ""); }

  function shortform(text) {
    try {
      var r = mods.shortform.convertToShortForm(String(text || ""));
      return { ok: true, text: r.text, changes: r.changes || [], replacements: r.replacements || [], count: (r.replacements || []).length, aiResolved: 0 };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  function normQuotes(x) { return String(x == null ? "" : x).replace(/[\u2018\u2019]/g, "'"); }
  function normCompare(x) { return normQuotes(x).replace(/\s+/g, " ").trim(); }
  function formatCheck(text, mode) {
    var t = clean(text).trim();
    if (!t) return { ok: true, items: [] };
    var m = (mode === "ny" || mode === "nj") ? mode : "bluebook";
    try {
      var C = mods.citations, S = mods.statutes, bb = mods.bluebook, ny = mods["ny-cite-form"];
      var cases = (C.extractCaseCitations(t, 1000).citations || []).map(function (c) {
        var full = String(c.matchText || c.displayText || "").trim(), raw = c.rawText || full;
        return { forms: [raw].concat((c.altRawTexts || c.altTexts || []).filter(function (x) { return x && x !== raw; })) };
      });
      var law = function (list) { return (list || []).map(function (s) { return { forms: [String(s.matchText || s.canonical || "").trim()] }; }); };
      var groups = [
        { arr: cases, kind: "case" },
        { arr: law(S.extractStatutes(t, 2000).statutes), kind: "statute" },
        { arr: law(S.extractCourtRules(t, 3000).rules), kind: "rule" }
      ];
      var items = [], seen = {};
      groups.forEach(function (g) {
        g.arr.forEach(function (c) {
          c.forms.forEach(function (form) {
            var original = String(form || "").trim();
            if (!original || seen[original.toLowerCase()]) return;
            seen[original.toLowerCase()] = true;
            var suggested = "";
            if (g.kind !== "case") {
              if (m === "nj") return;
              try { suggested = String(bb.toGridCanon(original, g.kind, m) || "").trim(); } catch (_) { suggested = ""; }
              if (suggested && normQuotes(suggested) !== normQuotes(original)) items.push({ original: original, suggested: suggested });
              return;
            }
            try { suggested = String(bb.toGridCanon(original, "case", m) || "").trim(); } catch (_) { suggested = ""; }
            var from = original;
            if (m === "ny" && suggested) {
              var f = ny.nyForm(original, t, function (x) { return bb.toGridCanon(x, "case", "ny"); });
              from = f.original; suggested = f.suggested;
            }
            if (suggested && normCompare(suggested) !== normCompare(from)) items.push({ original: from, suggested: suggested });
          });
        });
      });
      return { ok: true, items: items };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  function toaEntries(text) {
    try {
      var r = mods["toa-mark"].extractToaEntries(String(text || ""), {});
      return { ok: true, cases: r.cases || [], statutes: r.statutes || [], rules: r.rules || [] };
    } catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
  }

  window.OJLocal = {
    shortform: shortform, formatCheck: formatCheck, toaEntries: toaEntries,
    kindsForCitation: mods["authority-route"].kindsForCitation
  };

})();
