/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/statutes.js. Do not edit. */


(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Statutes = factory();
})(typeof self !== "undefined" ? self : this, function () {

const NY_LAW_NAMES = [
  "Abandoned Property Law", "Agriculture and Markets Law", "Alcoholic Beverage Control Law",
  "Alternative County Government Law", "Arts and Cultural Affairs Law", "Banking Law",
  "Benevolent Orders Law", "Business Corporation Law", "Canal Law", "Cannabis Law",
  "Civil Practice Law and Rules", "Civil Rights Law", "Civil Service Law", "Cooperative Corporations Law",
  "Correction Law", "County Law", "Court of Claims Act", "Criminal Procedure Law",
  "Debtor and Creditor Law", "Domestic Relations Law", "Economic Development Law", "Education Law",
  "Elder Law", "Election Law", "Eminent Domain Procedure Law", "Employers' Liability Law", "Energy Law",
  "Environmental Conservation Law", "Estates, Powers and Trusts Law", "Executive Law", "Family Court Act",
  "Financial Services Law", "General Associations Law", "General Business Law", "General City Law",
  "General Construction Law", "General Municipal Law", "General Obligations Law", "Highway Law",
  "Indian Law", "Insurance Law", "Judiciary Law", "Labor Law", "Legislative Law", "Lien Law",
  "Limited Liability Company Law", "Local Finance Law", "Mental Hygiene Law", "Military Law",
  "Multiple Dwelling Law", "Multiple Residence Law", "Municipal Home Rule Law", "Navigation Law",
  "New York City Civil Court Act", "New York City Criminal Court Act", "Not-for-Profit Corporation Law",
  "Parks, Recreation and Historic Preservation Law", "Partnership Law", "Personal Property Law",
  "Private Housing Finance Law", "Public Authorities Law", "Public Buildings Law", "Public Health Law",
  "Public Housing Law", "Public Lands Law", "Public Officers Law", "Public Service Law",
  "Racing, Pari-Mutuel Wagering and Breeding Law", "Railroad Law", "Rapid Transit Law",
  "Real Property Actions and Proceedings Law", "Real Property Law", "Real Property Tax Law",
  "Religious Corporations Law", "Retirement and Social Security Law", "Rural Electric Cooperative Law",
  "Second Class Cities Law", "Social Services Law", "Soil and Water Conservation Districts Law",
  "State Administrative Procedure Act", "State Finance Law", "State Technology Law",
  "Surrogate's Court Procedure Act", "Town Law", "Transportation Corporations Law",
  "Transportation Law", "Uniform City Court Act", "Uniform District Court Act", "Uniform Justice Court Act",
  "Vehicle and Traffic Law", "Veterans' Services Law", "Village Law", "Volunteer Ambulance Workers' Benefit Law",
  "Volunteer Firefighters' Benefit Law", "Workers' Compensation Law",
];

const NY_LAW_NAME_SRC = NY_LAW_NAMES.slice().sort((a, b) => b.length - a.length).map((n) =>
  n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/'/g, "['’]")
    .replace(/-for-Profit/, "-[Ff]or-[Pp]rofit")
    .replace(/ and /g, " (?:and|&) ")
    .replace(/ /g, "\\s+")
).join("|");

const NY_SPELLED_LAW_SRC =
  "\\b(?:(?:N\\.\\s*Y\\.|NY|New\\s+York)\\s+)?(?:" + NY_LAW_NAME_SRC + ")" +
  "(?:\\s*(?:§+|[Ss]ec\\.|[Ss]ection)\\s*|\\s+(?!(?:19|20)\\d\\d(?![\\d.\\-(])))" +
  "\\d+(?:[.-]\\d+)*(?:-[A-Za-z]{1,2}(?![A-Za-z]))?(?:\\s*\\((?:[A-Za-z]{1,5}|\\d{1,3})\\))*";

const STATUTE_PATTERN_FACTORIES = [

  () => /\b\d+\s+U\.S\.C\.(?:\s*(?:§+|sec\.?)\s*|\s+)(\d+)(?:\w*[a-z](?:-(?!\1[a-z])\d{1,3}[a-z]{0,2}\b)?|\w*)(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b\d+\s+C\.F\.R\.(?:\s*(?:§+|sec\.?)\s*\d+(?:\.\d+)*|\s+\d+(?:\.\d+)+)[a-z]?(?:-(?!\d+\.\d)\d+[a-z]?)?(?:\s*\([a-z0-9]+\))*/gi,

  () => /\bPub\.\s*L\.\s*No\.\s*\d+[\-–]\d+/gi,

  () => /\b\d+\s+Stat\.\s+\d+/g,

  () => /\b(?:U\.S\.|N\.\s*J\.|N\.\s*Y\.|Fla\.|Cal\.|U\.\s*S\.)\s+Const\.\s+(?:art\.\s*[IVXLCDM]+|amend\.\s*(?:[IVXLCDM]+|\d+))(?:\s*,\s*§+\s*\d+(?:\.\d+)*[a-z]?)?(?:\s*,\s*¶\s*\d+(?:[a-z\.\d]+)?)?(?:\s*,\s*cl\.\s*\d+)?/gi,

  () => /\bCal\.\s+(?:Code\s+(?:Civ|Crim)\.\s+Proc\.|Penal\s+Code|Civ\.\s+Code|Pen\.\s+Code|Bus\.\s+&\s+Prof\.\s+Code|Health\s+&\s+Safety\s+Code|Vehicle\s+Code|Educ\.\s+Code|Gov(?:t)?\.\s+Code|Welf\.\s+&\s+Inst\.\s+Code|Lab\.\s+Code|Fin\.\s+Code|Prob\.\s+Code|Ins\.\s+Code|Comm\.\s+Code|Corp\.\s+Code|Fam\.\s+Code|Evid\.\s+Code)\s*(?:§+|sec\.?|art\.?)\s*\d+(?:\.\d+)*[a-z]?(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b(?:N\.\s*J\.\s*S\.\s*A\.|N\.\s*J\.\s+Stat\.(?:\s+Ann\.)?)\s*(?:§+\s*)?\d+[A-Z]?:\d+[A-Z]?(?:-\d+(?:\.\d+)?)?(?:\s*\([a-z0-9]+\))*/gi,

  () => /\bNJSA\s*(?:§+\s*\d+[A-Z]?:\d+[A-Z]?(?:-\d+(?:\.\d+)?)?|\d+[A-Z]?:\d+[A-Z]?-\d+(?:\.\d+)?(?!\d)(?!:\d))(?:\s*\([a-z0-9]+\))*/gi,

  () => /\bN\.\s*J\.\s*A\.\s*C\.\s*\d+[A-Z]?:\d+[A-Z]?(?:-\d+(?:\.\d+)?)?(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b(?:N\.?\s*Y\.?\s+)?(?:CLS\s+)?(?:C\.\s*P\.\s*L\.\s*R\.?|C\.\s*P\.\s*L\.?|Penal\s+Law|Gen\.\s+Bus\.\s+Law|Gen\.\s+Oblig\.\s+Law|Real\s+Prop\.\s+(?:Acts|Law)|Bus\.\s+Corp\.\s+Law|Tax\s+Law|Lab\.\s+Law|Educ\.\s+Law|Exec\.\s+Law|Veh\.\s+&\s+Traf\.\s+Law|Pub\.\s+Health\s+Law|Dom\.?\s+Rel\.?(?:\s+Law)?|Mental\s+Hyg\.\s+Law|Soc\.\s+Servs\.\s+Law)(?:\s*(?:§+|sec\.?))?\s*\d+(?:[\.-]\d+)*(?:-[a-z]{1,2}(?![a-z]))?(?:\s*\([a-z0-9]+\))*/gi,

  () => new RegExp(NY_SPELLED_LAW_SRC, "g"),

  () => /\b(?:(?:N\.?\s*Y\.?\s+)?CLS\s+)?(?:CPLR|CPL|EPTL|RPL|RPAPL|BCL|UCC|GBL|VTL|EDL|LL|TXL|GOL|SCPA|DRL|SSL)\s+(?:§+\s*)?\d+(?:[\.-]\d+)*(?:-[A-Za-z]{1,2}(?![A-Za-z]))?(?:\s*\([A-Za-z0-9]+\))*/g,

  () => /\b(?:Fla\.\s+Admin\.\s+Code(?:\s+Ann\.)?\s+[Rr]\.|F\.A\.C\.)\s*\d+[A-Z]*-\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/g,

  () => /\bRPC\s+\d+\.\d+(?:\s*\([a-z0-9]+\))*/g,

  () => /\bFla\.\s+Stat\.(?:\s+Ann\.)?\s*(?:§+|sec\.?)\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,

  () => /\bRestatement\s+\((?:First|Second|Third|Fourth)\)\s+(?:of\s+)?[A-Z](?:[A-Za-z\s\(\)&]*[A-Za-z\(\)&]\s+|\s\s+)§+\s*\d+(?:\.\d+)*[A-Z]?/g,

  () => /\bU\.\s*C\.\s*C\.\s*§+\s*\d+[\-–]\d+(?:\s*\([a-z0-9]+\))*/gi,
];

const COURT_RULE_PATTERN_FACTORIES = [

  () => /\bFed\.\s*R(?:\.|ules?)\s*(?:Civ|Crim|Evid|App|Bankr)\.(?:\s*(?:Proc\.?|P\.?|\.))?\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/g,

  () => /\b(?:Federal\s+Rules?\s+of\s+(?:(?:Civil|Criminal|Appellate|Bankruptcy)\s+Procedure|Evidence)|Florida\s+Rules?\s+of\s+(?:(?:Civil|Criminal|Appellate|Juvenile)\s+Procedure|General\s+Practice\s+(?:and|&)\s+Judicial\s+Administration|Judicial\s+Administration)|Florida\s+Family\s+Law\s+Rules?\s+of\s+Procedure|Florida\s+Probate\s+Rules?)\s+(?:Rule\s+)?\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,
  () => /\bRules?\s+\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*\s+of\s+the\s+(?:Federal\s+Rules\s+of\s+(?:(?:Civil|Criminal|Appellate|Bankruptcy)\s+Procedure|Evidence)|Florida\s+Rules\s+of\s+(?:Civil|Criminal|Appellate|Juvenile)\s+Procedure)\b/gi,
  () => /\b(?:FRCP|FRCrP|FRCRP|FRAP|FRBP|FRE|F\.R\.(?:C|Cr|A|B)\.P\.|F\.R\.E\.)\s*(?:Rule\s+)?\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/g,

  () => /\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+(?:Civ|Crim|App|Bankr|Bnkr)\.?\s+Proc?\.?\s+R\.?\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,
  () => /\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+Evid\.?\s+R\.?\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b(?:Sup\.|S\.)\s+Ct\.\s+R\.\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/g,

  () => /\b(?:D\.N\.J\.|S\.D\.N\.Y\.|E\.D\.N\.Y\.|N\.D\.N\.Y\.|W\.D\.N\.Y\.|S\.D\.\s*Fla\.|M\.D\.\s*Fla\.|N\.D\.\s*Fla\.|D\.\s*Mass\.|D\.\s*Conn\.|D\.\s*Md\.|D\.\s*Del\.|D\.\s*D\.C\.|E\.D\.\s*Pa\.|M\.D\.\s*Pa\.|W\.D\.\s*Pa\.|N\.D\.\s*Cal\.|S\.D\.\s*Cal\.|E\.D\.\s*Cal\.|C\.D\.\s*Cal\.|N\.D\.\s*Ill\.|N\.D\.\s*Tex\.|S\.D\.\s*Tex\.)\s+(?:L\.\s*(?:Civ|Crim|R)\.(?:\s*(?:R\.?|\.))?|Local\s+(?:Civ\.\s*R\.|Crim\.\s*R\.|Civil\s+R\.|Criminal\s+R\.|R\.))\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/g,

  () => /\b(?:N\.\s*J\.\s+(?:Ct\.\s+R\.|Court\s+Rules?|Rules?\s+of\s+Court)|New\s+Jersey\s+(?:Court\s+Rules?|Rules?\s+of\s+Court)|Rules?|R\.)\s*\d+:\d+[A-Z]?(?:-\d+[a-z]?)?(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b(?:N\.?\s?J\.?\s?R\.?\s?E\.?|N\.?\s?J\.?\s*R\.?\s*Evid\.?|N\.?\s?J\.?\s*Evid\.?\s*R\.?|New\s+Jersey\s+Rules?\s+of\s+Evidence)\s*(?:Rule\s+)?\d{3,4}(?:\s*\([a-z0-9]+\))*/gi,

  () => /\b\d+\s+N\.?\s*Y\.?\s*C\.?\s*R\.?\s*R\.?(?:\s*(?:§+|sec\.?))?\s*\d+(?:[\.-][a-z0-9]+)*(?:\s*\([a-z0-9]+\))*/gi,

  () => /\bFla\.\s*(?:Prob\.\s*R\.|Fam\.\s*L\.\s*R\.\s*P\.)\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,
  () => /\bFla\.\s*R\.\s*(?:Civ|Crim|App|Jud|Fam|Gen|Juv|Prob)\.(?:\s*(?:P\.?|L\.?|R\.?|Admin\.|Prac\.|App\.))?\s*\d+(?:\.\d+)*(?:\s*\([a-z0-9]+\))*/gi,
];

const _TAIL_SEP = /(?:\s*,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+|\s*&\s*)/y;

const _TAIL_RANGE = /(?:\s*[-–—]\s*|\s+(?:through|thru)\s+)(?=\d)/y;
const _TAIL_SUB = "\\(\\s*(?:[A-Za-z]{1,5}|\\d{1,3})\\s*\\)";
const _TAIL_SUBS = new RegExp(_TAIL_SUB + "(?:\\s?" + _TAIL_SUB + ")*", "y");
const _TAIL_SEC = new RegExp("(\\d[\\dA-Za-z]*(?:[.:\\-\\u2013]\\d[\\dA-Za-z]*)*)((?:\\s?" + _TAIL_SUB + ")*)", "y");
const _ROMAN_L = /^(?:ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv)$/, _ROMAN_U = /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV)$/;
function _subsOf(s) { const out = []; const re = /\(\s*([A-Za-z0-9]+)\s*\)/g; let m; while ((m = re.exec(String(s || "")))) out.push(m[1]); return out; }

function _subKinds(path) {
  let lower = 0, upper = 0;
  return path.map((g) => (/^\d+$/.test(g) ? "d" : /^[A-Z]+$/.test(g) ? (upper++ ? "R" : "U") : /^[a-z]+$/.test(g) ? (lower++ ? "r" : "l") : "x"));
}

function _subLevel(path, g) {
  const kinds = _subKinds(path);
  let want;
  if (/^\d+$/.test(g)) want = ["d"];
  else if (/^[A-Z]+$/.test(g)) want = _ROMAN_U.test(g) || /^[IVX]$/.test(g) ? ["R", "U"] : ["U"];
  else if (/^[a-z]+$/.test(g)) want = _ROMAN_L.test(g) || /^[ivx]$/.test(g) ? ["r", "l"] : ["l"];
  else return -1;
  for (const k of want) { const j = kinds.lastIndexOf(k); if (j >= 0) return j; }
  return -1;
}

function rangeOf(section) {
  var s = String(section == null ? "" : section).replace(/[\u2010-\u2015]/g, "-");
  var i = s.indexOf("-");
  if (i <= 0 || i === s.length - 1) return null;
  var L = s.slice(0, i), R = s.slice(i + 1);
  var lm = /^(\d+)(.*)$/.exec(L), rm = /^(\d+)(.*)$/.exec(R);
  if (!lm || !rm || R === L) return null;
  var li = Number(lm[1]), ri = Number(rm[1]);
  if (L.indexOf(".") >= 0) { if (R.indexOf(".") < 0 || ri < li) return null; }
  else if (!(ri > li || (ri === li && /^[A-Za-z]/.test(rm[2])))) return null;
  return { from: L, to: R };
}
function tailSpans(text, end, cite) {
  const str = String(text == null ? "" : text), out = [];
  const whole = String(cite == null ? "" : cite).replace(/\s+/g, " ").trim().replace(/[,;]$/, "");
  const sm0 = /(?:\s?\(\s*[A-Za-z0-9]+\s*\))+$/.exec(whole);
  const core = sm0 ? whole.slice(0, sm0.index) : whole;
  const cm = /^(.*?)(\d[\dA-Za-z]*(?:[.:\-\u2013]\d[\dA-Za-z]*)*)$/.exec(core);
  if (!cm) return out;

  const lead = !!sm0 && /^\s/.test(sm0[0]), between = !!sm0 && /\)\s+\(/.test(sm0[0]);
  const plural = /§§/.test(cm[1]);
  const prefix = cm[1].replace(/§§+/, "§");
  let sec = cm[2], path = sm0 ? _subsOf(sm0[0]) : [];

  if (path.some((g) => /^\d{4,}$/.test(g))) return out;
  const write = (n, p, gap) => prefix + n + (p.length ? (lead ? " " : "") + p.map((g) => "(" + g + ")").join(gap ? " " : "") : "");
  const digits = (n) => (/^\d+/.exec(n) || [""])[0].length;
  let pos = Number(end) || 0;
  for (let n = 0; n < 12; n++) {
    _TAIL_SEP.lastIndex = pos;
    let sep = _TAIL_SEP.exec(str);
    if (!sep && plural) { _TAIL_RANGE.lastIndex = pos; sep = _TAIL_RANGE.exec(str); }
    if (!sep) break;
    const at = pos + sep[0].length;
    if (str.charAt(at) === "(") {
      if (!path.length) break;
      _TAIL_SUBS.lastIndex = at;
      const m = _TAIL_SUBS.exec(str);
      if (!m) break;
      const groups = _subsOf(m[0]);
      const j = _subLevel(path, groups[0]);
      if (j < 0) break;
      const rest = str.slice(at + m[0].length, at + m[0].length + 30);
      if (/^[A-Za-z0-9]/.test(rest)) break;

      if (groups.length === 1 && /^(?:a|A|1|i|I)$/.test(groups[0]) && /^\s+(?!(?:and|or|of)\b)[a-z]/.test(rest)) break;
      path = path.slice(0, j).concat(groups);
      out.push({ start: at, end: at + m[0].length, cite: write(sec, path, j === 0 && groups.length > 1 ? /\)\s+\(/.test(m[0]) : between), tail: true });
      pos = at + m[0].length;
      continue;
    }
    _TAIL_SEC.lastIndex = at;
    const m = _TAIL_SEC.exec(str);
    if (!m) break;
    const groups = _subsOf(m[2]);
    const rest = str.slice(at + m[0].length, at + m[0].length + 30);
    const colon = m[1].indexOf(":") >= 0;
    if ((sec.indexOf(":") >= 0) !== colon || !(plural || groups.length || colon) || Math.abs(digits(m[1]) - digits(sec)) > 1) break;

    if (/^[A-Za-z0-9]/.test(rest) || /^\s+[A-Z][A-Za-z]*\./.test(rest) || /^\s*[ap]\.?m\b/i.test(rest)) break;
    sec = m[1]; path = groups;
    out.push({ start: at, end: at + m[0].length, cite: prefix + m[0].replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")"), tail: true, section: true });
    pos = at + m[0].length;
  }
  return out;
}

function tailsOf(text, spans) {
  const list = (Array.isArray(spans) ? spans : []).filter((x) => x && x.end > x.start);
  const out = [];
  const taken = (t) => list.some((o) => t.start < o.end && o.start < t.end) || out.some((o) => t.start < o.end && o.start < t.end);
  for (const x of list) {
    if (x.tail) continue;
    for (const t of tailSpans(text, x.end, x.cite)) { if (taken(t)) break; if (x.kind) t.kind = x.kind; out.push(t); }
  }
  return out;
}

const RULE_SET_NAMES = {
  civil: "Fed. R. Civ. P.", civ: "Fed. R. Civ. P.", frcp: "Fed. R. Civ. P.",
  criminal: "Fed. R. Crim. P.", crim: "Fed. R. Crim. P.", frcrp: "Fed. R. Crim. P.",
  appellate: "Fed. R. App. P.", app: "Fed. R. App. P.", frap: "Fed. R. App. P.",
  bankruptcy: "Fed. R. Bankr. P.", bankr: "Fed. R. Bankr. P.", frbp: "Fed. R. Bankr. P.",
  evidence: "Fed. R. Evid.", evid: "Fed. R. Evid.", fre: "Fed. R. Evid.",
};
const FLA_SET_NAMES = { civil: "Fla. R. Civ. P.", civ: "Fla. R. Civ. P.", criminal: "Fla. R. Crim. P.", crim: "Fla. R. Crim. P.", appellate: "Fla. R. App. P.", app: "Fla. R. App. P.", juvenile: "Fla. R. Juv. P.", juv: "Fla. R. Juv. P." };
function ruleSetCanon(cite) {
  const c = String(cite);
  const num = (n) => n.replace(/\s+(?=\()/g, "");
  let m = c.match(/^Rules?\s+(\d[\d.]*(?:\s*\([a-z0-9]+\))*)\s+of\s+the\s+(Federal|Florida)\s+Rules\s+of\s+(Civil|Criminal|Appellate|Bankruptcy|Juvenile|Evidence)\b/i);
  if (m) {
    const set = (/^fed/i.test(m[2]) ? RULE_SET_NAMES : FLA_SET_NAMES)[m[3].toLowerCase()];
    return set ? set + " " + num(m[1]) : c;
  }
  m = c.match(/^Federal\s+Rules?\s+of\s+(Civil|Criminal|Appellate|Bankruptcy|Evidence)(?:\s+Procedure)?\s+(?:Rule\s+)?(?=\d)/i)
    || c.match(/^Fed\.\s*R(?:\.|ules?)\s*(Civ|Crim|Evid|App|Bankr)\.(?:\s*(?:Proc\.?|P\.?|\.))?\s*(?=\d)/);
  if (m) return RULE_SET_NAMES[m[1].toLowerCase()] + " " + c.slice(m[0].length);
  m = c.match(/^(FRCP|FRCrP|FRCRP|FRAP|FRBP|FRE|F\.R\.(?:C|Cr|A|B)\.P\.|F\.R\.E\.)\s*(?:Rule\s+)?(?=\d)/);
  if (m) {
    const k = m[1].replace(/\./g, "").toLowerCase();
    const set = RULE_SET_NAMES[k];
    if (set) return set + " " + c.slice(m[0].length);
  }
  m = c.match(/^Florida\s+Rules?\s+of\s+(Civil|Criminal|Appellate|Juvenile)\s+Procedure\s+(?:Rule\s+)?(?=\d)/i)
    || c.match(/^Fla\.\s*R\.\s*(Civ|Crim|App|Juv)\.\s*P\.\s*(?=\d)/);
  if (m) return FLA_SET_NAMES[m[1].toLowerCase()] + " " + c.slice(m[0].length);
  const fla = [
    [/^Florida\s+Rules?\s+of\s+General\s+Practice\s+(?:and|&)\s+Judicial\s+Administration\s+(?:Rule\s+)?(?=\d)/i, "Fla. R. Gen. Prac. & Jud. Admin."],
    [/^Florida\s+Rules?\s+of\s+Judicial\s+Administration\s+(?:Rule\s+)?(?=\d)/i, "Fla. R. Jud. Admin."],
    [/^(?:Florida\s+Family\s+Law\s+Rules?\s+of\s+Procedure\s+(?:Rule\s+)?|Fla\.\s*Fam\.\s*L\.\s*R\.\s*P\.\s*)(?=\d)/i, "Fla. Fam. L. R. P."],
    [/^(?:Florida\s+Probate\s+Rules?\s+(?:Rule\s+)?|Fla\.\s*Prob\.\s*R\.\s*)(?=\d)/i, "Fla. Prob. R."],
  ];
  for (const [re, set] of fla) { m = c.match(re); if (m) return set + " " + c.slice(m[0].length); }
  return c;
}

function canonOf(matchText) {

  let canonical = String(matchText == null ? "" : matchText).replace(/^(?:N\.?\s*Y\.?\s+)?CLS\s+/i, "");

  canonical = canonical.replace(/^(?:Rules?|R\.)\s*(?=\d+:\d)/i, "N.J. Ct. R. ");

  canonical = canonical.replace(/^(?:N\.?\s*J\.?|New\s+Jersey)\s+(?:Ct\.?\s*R\.?|Court\s+Rules?|Rules?\s+of\s+Court)\s*(?=\d+[A-Z]?:\d)/i, "N.J. Ct. R. ");
  canonical = ruleSetCanon(canonical);

  canonical = canonical.replace(/^(?:N\.?\s?J\.?\s?R\.?\s?E\.?|N\.?\s?J\.?\s*R\.?\s*Evid\.?|N\.?\s?J\.?\s*Evid\.?\s*R\.?|New\s+Jersey\s+Rules?\s+of\s+Evidence)\s*(?:Rule\s+)?(?=\d)/i, "N.J.R.E. ");

  canonical = canonical.replace(/^NJSA\s*/i, "N.J.S.A. ");
  return canonical;
}

function _extractByFactories(flat, factories, startBookmarkId, bookmarkPrefix) {
  const seen = new Set();
  const items = [];
  const hits = [];
  let bookmarkCounter = typeof startBookmarkId === "number" ? startBookmarkId : 2000;
  for (const factory of factories) {
    const regex = factory();
    let sm;
    while ((sm = regex.exec(flat)) !== null) {

      const matchText = sm[0].trim().replace(/[,;]\s*$/, "").replace(/\s+/g, " ");
      hits.push({ end: sm.index + sm[0].replace(/[,;\s]+$/, "").length, matchText });
      const key = matchText.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const canonical = canonOf(matchText);

      const bookmarkName = bookmarkPrefix + bookmarkCounter;
      items.push({ matchText, canonical, bookmarkName, bookmarkId: bookmarkCounter });
      bookmarkCounter++;
    }
  }

  const canonSeen = new Set(items.map((it) => String(it.canonical).toLowerCase()));
  for (const h of hits) {
    let tails = [];
    try { tails = tailSpans(flat, h.end, h.matchText); } catch (_) { tails = []; }

    if (tails.some((t) => t.section) && /§§/.test(h.matchText)) {
      const own = items.find((it) => !it.tail && it.matchText === h.matchText);
      const single = canonOf(h.matchText.replace(/§§+/, "§"));
      if (own && own.canonical !== single && !canonSeen.has(single.toLowerCase())) { canonSeen.delete(String(own.canonical).toLowerCase()); own.canonical = single; canonSeen.add(single.toLowerCase()); }
    }
    for (const t of tails) {
      const canonical = canonOf(t.cite);
      const k = canonical.toLowerCase();
      if (canonSeen.has(k)) continue;
      canonSeen.add(k);
      items.push({ matchText: h.matchText, canonical, bookmarkName: bookmarkPrefix + bookmarkCounter, bookmarkId: bookmarkCounter, tail: true, tailText: flat.slice(t.start, t.end) });
      bookmarkCounter++;
    }
  }
  return { items, nextBookmarkId: bookmarkCounter };
}

function extractStatutes(flat, startBookmarkId) {

  const r = _extractByFactories(flat, STATUTE_PATTERN_FACTORIES, startBookmarkId, "TOA_S_");
  return { statutes: r.items, nextBookmarkId: r.nextBookmarkId };
}

function extractCourtRules(flat, startBookmarkId) {
  const r = _extractByFactories(flat, COURT_RULE_PATTERN_FACTORIES, startBookmarkId, "TOA_R_");
  return { rules: r.items, nextBookmarkId: r.nextBookmarkId };
}

function scanSpans(str) {
  const text = String(str == null ? "" : str);
  const spans = [];

  const all = STATUTE_PATTERN_FACTORIES.concat(COURT_RULE_PATTERN_FACTORIES);
  for (const factory of all) {
    const kind = STATUTE_PATTERN_FACTORIES.indexOf(factory) === -1 ? "rule" : "statute";
    let re = factory();
    if (!re.global) re = new RegExp(re.source, (re.flags || "").replace("g", "") + "g");
    let m;
    while ((m = re.exec(text)) !== null) {
      const cite = m[0].trim().replace(/[,;]\s*$/, "");
      if (cite) spans.push({ start: m.index, end: m.index + m[0].length, cite, kind });
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let last = -1;
  for (const s of spans) { if (s.start >= last && s.end > s.start) { out.push(s); last = s.end; } }

  let more = [];
  try { more = tailsOf(text, out); } catch (_) { more = []; }
  return more.length ? out.concat(more).sort((a, b) => a.start - b.start) : out;
}

return {
  STATUTE_PATTERN_FACTORIES,
  COURT_RULE_PATTERN_FACTORIES,
  rangeOf,
  extractStatutes,
  extractCourtRules,
  scanSpans,
  tailSpans,
  tailsOf,
  canonOf,
};
});
