/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/citations.js. Do not edit. */


const INVISIBLE_RE = /[\u200B-\u200F\u2060\uFEFF]/g;
function stripInvisible(s) { return String(s == null ? "" : s).replace(INVISIBLE_RE, ""); }

function sanitizeCiteDashes(s) {
  return String(s)
    .replace(INVISIBLE_RE, "")
    .replace(/[‒–—―]/g, "-")
    .replace(/­/g, "")
    .replace(/\xE2\x80\x93/g, "-")
    .replace(/\xE2\x80\x94/g, "-")
    .replace(/ΓÇô/g, "-")
    .replace(/ΓÇö/g, "-")
    .replace(/â€“/g, "-")
    .replace(/â€”/g, "-")
    .replace(/Â/g, "-")
    .replace(/Â/g, "-");
}

function normalizeVDot(s) {
  if (s == null) return s;

  return String(s).replace(/(^|[^A-Za-z.])v(?=[^A-Za-z.])/g, "$1v.");
}

function _nyBase(cite) {
  return String(cite || "").replace(/\([^)]*\)/g, "").replace(/[.,;:]+\s*$/, "").replace(/\s+/g, " ").trim();
}
const _NY_SPELLING_STEPS = [
  (s) => s.replace(/[‘’]/g, "'"),
  (s) => s.replace(/^New\s+York\s+/i, "N.Y. "),
  (s) => s.replace(/(\d)-([a-z]{1,2})(?![A-Za-z])/g, (m, d, l) => d + "-" + l.toUpperCase()),
  (s) => s.replace(/\s+and\s+/g, " & "),
  (s) => s.replace(/\s+(?:Law|Act)\s*(?:§+\s*)?(?=\d)/, " § "),
  (s) => (/\s(?:Law|Act)\b/.test(s) && !/^(?:N\.?\s*Y\.?|New\s+York)\s/i.test(s)) ? "N.Y. " + s : s,
];
function _nySpellings(base) {

  const forms = [base];
  for (const step of _NY_SPELLING_STEPS) {
    for (const s of forms.slice()) { const t = step(s); if (t && forms.indexOf(t) === -1) forms.push(t); }
  }
  return forms;
}
function nyAlternateSpellings(cite) {
  const base = _nyBase(cite);
  return base ? _nySpellings(base).slice(1) : [];
}

function nyCiteCandidates(cite) {
  const base = _nyBase(cite);
  if (!base) return [];
  const out = new Set();
  for (const f of _nySpellings(base)) {
    const dedot = f.replace(/([A-Z])\./g, "$1").replace(/\s+/g, " ").trim();
    for (const s of [f, dedot]) { out.add(s); out.add(s.replace(/\s*§+\s*/g, " ").replace(/\s+/g, " ").trim()); }
  }
  return Array.from(out).filter(Boolean);
}

function normalizeCitation(cite) {
  let n = sanitizeCiteDashes(cite);

  n = n.replace(/,?\s+at\s+\*\d+(?:\s*-\s*\*?\d+)?/g, "");
  n = n.replace(/\s+at\s+\d+[-\d]*/g, "");
  n = n.replace(/(\d+)(?:,\s*\d+(?:\s*-\s*\d+)?)+(\s*[\(\[])/g, "$1$2");
  n = n.replace(/(\d+)(?:,\s*\d+(?:\s*-\s*\d+)?)+\s*$/g, "$1");
  return n.trim();
}

function stripToaPincites(cite) {
  let n = sanitizeCiteDashes(String(cite == null ? "" : cite));

  n = n.replace(/,?\s+at\s+\*\d+(?:\s*-\s*\*?\d+)?/gi, "");

  n = n.replace(/\s+at\s+\d+(?:\s*-\s*\d+)?/gi, "");

  n = n.replace(/(\d)((?:,\s*\d+(?:\s*-\s*\d+)?)+)(,\s*\d+\s+[A-Z])/g, "$1$3");

  n = n.replace(/(\d)(?:,\s*\d+(?:\s*-\s*\d+)?)+(\s*[\(\[])/g, "$1$2");

  n = n.replace(/(\d)(?:,\s*\d+(?:\s*-\s*\d+)?)+\s*$/g, "$1");
  return n.replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
}

function splitCaseName(canonical) {
  const mm = String(canonical).match(/^([\s\S]*?),\s+(\d[\s\S]*)$/);
  if (mm) return { name: mm[1].trim() + ",", rest: mm[2].trim() };
  return { name: String(canonical), rest: "" };
}

const SIGNAL_WORDS_RE = /^(?:See(?:\s+also|\s+e\.g\.,?)?|Cf\.?|Accord|Compare|But|But\s+see|E\.g\.,?|e\.g\.,?|Contra|Generally|See,?\s+e\.g\.,?|In(?!\s+(?:re|the|Interest|Matter)\b)|Under(?!\s+(?:Seal|Armour)\b)|Applying)\s+/i;

function canonicalize(raw) {
  let c = String(raw).trim();
  while (SIGNAL_WORDS_RE.test(c)) c = c.replace(SIGNAL_WORDS_RE, "");

  c = c.replace(/^[^A-Z0-9À-ÖØ-ÞĀ-ſ]+/, "").trim();
  c = normalizeCitation(c);
  return c.replace(/,?\s*$/, "").trim();
}

const CAPTION_LEAD_SRC = "(?:State\\s+in\\s+the\\s+Interest\\s+of|In\\s+re|In\\s+the\\s+(?:Matter|Interest)\\s+of|Matter\\s+of|Estate\\s+of|Ex\\s+parte|Application\\s+of|Adoption\\s+of|Guardianship\\s+of|Conservatorship\\s+of|Custody\\s+of|Will\\s+of|Petition\\s+of|Marriage\\s+of|Accounting\\s+of)";

const CAPTION_LEAD_RE = new RegExp("^\\s*" + CAPTION_LEAD_SRC + "\\b", "i");

let _reportersSrc = "";
function reportersSource() {
  if (!_reportersSrc) buildCitationRegex();
  return _reportersSrc;
}

function buildCitationRegex() {

  const reporters = [

    "U\\.?S\\.?",
    "S\\.?\\s*Ct\\.?",
    "L\\.?\\s*Ed\\.?\\s*2d",
    "F\\.?\\s*\\d+[a-z]*",
    "F\\.?\\s*Supp\\.?\\s*\\d*[a-z]*",
    "Fed\\.?\\s*App'?x\\.?",
    "F\\.?\\s*App'?x",

    "F\\.?\\s*R\\.?\\s*D\\.?",
    "B\\.?R\\.?",
    "Fed\\.?\\s*Cl\\.?",
    "Cl\\.?\\s*Ct\\.?",
    "T\\.?C\\.?(?:\\s*M\\.?)?",

    "(?:[A-Z][A-Za-z]*\\.?\\s*){0,4}LEXIS",
    "WL",

    "A\\.?\\s*\\d+[a-z]*",
    "So\\.?\\s*\\d*[a-z]*",
    "S\\.?W\\.?\\s*\\d+[a-z]*",
    "N\\.?W\\.?\\s*\\d+[a-z]*",
    "N\\.?E\\.?\\s*\\d+[a-z]*",
    "P\\.?\\s*\\d+[a-z]*",

    "N\\.?J\\.?\\s*Super\\.?",
    "N\\.?J\\.?L\\.?",
    "N\\.?J\\.?\\s*Eq\\.?",
    "N\\.?J\\.?\\s*Misc\\.?",
    "N\\.?J\\.?",

    "N\\.?Y\\.?\\s*S\\.?\\s*\\d+[a-z]*",
    "N\\.?Y\\.?\\s*\\d+[a-z]+",
    "N\\.?Y\\.?",
    "A\\.?D\\.?\\s*\\d*[a-z]*",
    "Misc\\.?\\s*\\d*[a-z]*",

    "Cal\\.?\\s*Rptr\\.?\\s*\\d*[a-z]*",
    "Cal\\.?(?:\\s*App\\.?)?\\s*\\d*[a-z]*",

    "Ill\\.?\\s*\\d*[a-z]*",
    "Wis\\.?\\s*\\d*[a-z]*",
    "Mass\\.?\\s*\\d*[a-z]*",
    "Pa\\.?\\s*\\d*[a-z]*",
    "Ohio\\s*St\\.?\\s*\\d*[a-z]*",
    "Mich\\.?\\s*\\d*[a-z]*",

    "N\\.?Y\\.?\\s*Slip\\s*Op\\.?",
    "N\\.?J\\.?\\s*Tax",

    "S\\.\\s*E\\.(?:\\s*[23]d)?", "SE[23]d",
    "Fla\\.\\s*L\\.\\s*Weekly(?:\\s*(?:Supp|Fed)\\.)?", "Fla\\.(?:\\s*Supp\\.(?:\\s*2d)?)?",
    "Conn\\.(?:\\s*App\\.|\\s*Supp\\.)?", "Md\\.(?:\\s*App\\.)?", "W\\.\\s*Va\\.", "Va\\.(?:\\s*App\\.)?", "Vt\\.",
    "Ga\\.(?:\\s*App\\.)?", "N\\.\\s*C\\.(?:\\s*App\\.)?", "S\\.\\s*C\\.", "N\\.\\s*H\\.", "N\\.\\s*M\\.(?:\\s*App\\.)?", "N\\.\\s*D\\.", "S\\.\\s*D\\.", "R\\.\\s*I\\.",
    "Ohio\\s*App\\.(?:\\s*\\d[a-z]+)?", "Ohio\\s*Misc\\.(?:\\s*\\d[a-z]+)?",
    "Pa\\.\\s*Super\\.", "Pa\\.\\s*Commw\\.", "Pa\\.\\s*Cmwlth\\.", "Pa\\.\\s*D\\.\\s*&\\s*C\\.(?:\\s*\\d[a-z]+)?",
    "Ill\\.\\s*App\\.(?:\\s*\\d[a-z]+)?", "Ill\\.\\s*Dec\\.", "Mass\\.\\s*App\\.\\s*Ct\\.", "Mass\\.\\s*App\\.\\s*Div\\.", "Mich\\.\\s*App\\.",
    "Wash\\.(?:\\s*App\\.)?(?:\\s*\\d[a-z]+)?", "Minn\\.", "Iowa", "Kan\\.(?:\\s*App\\.)?(?:\\s*\\d[a-z]+)?", "Ky\\.", "La\\.(?:\\s*App\\.)?",
    "Me\\.", "Miss\\.", "Mo\\.(?:\\s*App\\.)?", "Mont\\.", "Neb\\.(?:\\s*App\\.)?", "Nev\\.", "Okla\\.", "Or\\.(?:\\s*App\\.)?",
    "Tenn\\.(?:\\s*App\\.)?", "Tex\\.", "Utah(?:\\s*2d)?", "Wyo\\.", "Alaska", "Ala\\.(?:\\s*App\\.)?", "Ark\\.(?:\\s*App\\.)?",
    "Ariz\\.(?:\\s*App\\.)?", "Colo\\.(?:\\s*App\\.)?", "Del\\.(?:\\s*Ch\\.)?", "Haw\\.(?:\\s*App\\.)?", "Idaho", "Ind\\.(?:\\s*App\\.)?",
    "Ct\\.\\s*Cl\\.", "U\\.\\s*S\\.\\s*App\\.\\s*D\\.\\s*C\\.", "Vet\\.\\s*App\\.", "M\\.\\s*J\\.", "Ct\\.\\s*Int'?l\\s*Trade", "F\\.\\s*Cas\\.",
  ].join("|");
  _reportersSrc = reporters;

  const pinpoint = "(?:,\\s*\\d+\\b(?:\\s*[\\-\\u2013\\u2014]\\s*\\d+\\b)?(?!\\s+[A-Za-z]))*";

  const slipTableMarker = "(?:\\([A-Z]{1,2}\\)|\\[[A-Z]{1,2}\\])?";

  const reporterPat = "\\d+\\s+(?:" + reporters + ")\\s+(?:[A-Z](?=\\d))?\\d+(?![A-Za-z])" + slipTableMarker + pinpoint;
  const parenPat = "(?:\\s*(?:\\([^)]{2,50}\\)|\\[[^\\]]{2,50}\\]))";

  const partyWord = "(?:(?=[A-ZÀ-ÖØ-ÞĀĂĄĆĈĊČĎĐĒĔĖĘĚĜĞĠĢĤĦĨĪĬĮİĲĴĶĹĻĽĿŁŃŅŇŊŌŎŐŒŔŖŘŚŜŞŠŢŤŦŨŪŬŮŰŲŴŶŸŹŻŽ])[A-Za-zÀ-ÖØ-öø-ÿ\\u0100-\\u017F'’][A-Za-z0-9À-ÖØ-öø-ÿ\\u0100-\\u017F'’.\\-&/]*|\\d+(?:st|nd|rd|th)(?![A-Za-z])|\\d[\\d'’.&\\-]*[A-Za-zÀ-ÖØ-öø-ÿ\\u0100-\\u017F][A-Za-z0-9À-ÖØ-öø-ÿ\\u0100-\\u017F'’.\\-&/]*)";

  const numRangeLead = "(?<![\\d\\-*])(?<!(?:\\bat|\\bpp?\\.|\\bpages)\\s)\\d+(?:-\\d+)+(?![A-Za-z0-9])(?=\\s+(?:[A-Z0-9][A-Za-z0-9'’.\\-&/]*,?\\s+){1,4}(?:(?:St|Str|Ave|Av|Blvd|Rd|Dr|Ln|Pl|Ter|Terr|Hwy|Pkwy|Bldg|Apts?|Assocs?|Assn|Corp|Inc|Co)\\.|Street|Avenue|Boulevard|Road|Drive|Lane|Place|Terrace|Highway|Parkway|Broadway|Plaza|Realty|Associates|Holdings?|Properties|Owners|Apartments?|Garage|Building|Housing|L\\.L\\.C|L\\.P|(?:LLC|LLP|PLLC|LP)\\b))";

  const numStreetLead = "(?<![\\d\\-*,.$§])(?<!(?:\\bat|\\bpp?\\.|\\bpages|\\bNo\\.?|\\b[Ii]n|\\b[Oo]f|\\b[Ss]ince|\\b[Uu]ntil|\\b[Bb]y)\\s)\\d{1,5}(?![\\dA-Za-z\\-])(?=\\s+(?:[A-Z0-9][A-Za-z0-9'’.\\-&/]*\\s+){0,3}(?:(?:St|Str|Ave|Av|Blvd|Rd|Dr|Ln|Pl|Ct|Ter|Terr|Hwy|Pkwy)\\.|Street|Avenue|Boulevard|Road|Drive|Lane|Place|Court|Terrace|Highway|Parkway|Broadway|Plaza)(?![A-Za-z]))";

  const contWord = "(?:" + partyWord + "|\\d+|\\((?=[A-Za-z])[A-Za-z][A-Za-z.'’&]*(?:\\s[A-Za-z][A-Za-z.'’&]*){0,3}\\))";

  const nameParticle = "(?:(?:de|del|della|der|des|di|da|du|dos|das|van|von|den|ter|ten|la|le)\\s+){1,3}(?=[A-ZÀ-ÖØ-Þ])";
  const partyBase = "(?:(?:" + numRangeLead + "|" + numStreetLead + ")\\s+|" + nameParticle + ")?" + partyWord + "(?:\\s+(?:(?:(?:of|the|and|for|in|at|by|on|to|de|del|la|el|ex|rel\\.?|et|al|&|d/b/a)\\s+)*)" + contWord + "){0,6}";

  const corpList = "LLC|L\\.L\\.C\\.?|Inc\\.?|Incorporated|Corp\\.?|Corporation|Co\\.?|Company|Ltd\\.?|Limited|LP|L\\.P\\.?|LLP|L\\.L\\.P\\.?|N\\.A\\.?|NA(?![A-Za-z])|FSB(?![A-Za-z])|F\\.S\\.B\\.?|N\\.V\\.?|S\\.A\\.?|P\\.C\\.?|P\\.A\\.?|PLLC|P\\.L\\.L\\.C\\.?|PLC|Assn\\.?|Association|Assoc\\.?|PC(?![A-Za-z])|INC(?![A-Za-z])\\.?|LTD(?![A-Za-z])\\.?|CORP(?![A-Za-z])\\.?|LLC\\.|L\\.C\\.|S\\.[Pp]\\.A\\.?|S\\.S\\.B\\.?|Jr\\.?|Sr\\.?|M\\.D\\.?|D\\.O\\.?|Esq\\.?|II(?![A-Za-z])|III(?![A-Za-z])|IV(?![A-Za-z])";

  const corpSuffix = "(?:,\\s*(?:" + corpList + "))";

  const lawFirmTail = "(?:\\s*,\\s*" + partyWord + "(?:\\s+&\\s+" + partyWord + ")?){1,8}\\s*,\\s*(?:" + corpList + ")";

  const bareNameChain = "(?:\\s*,\\s*" + partyWord + "){0,5}\\s*,\\s*" + partyWord + "(?:\\s+" + partyWord + "){0,3}\\s+&\\s+" + partyWord + "(?:\\s+" + partyWord + "){0,4}";

  const stateList = "Ala|Alaska|Ariz|Ark|Cal|Colo|Conn|Del|Fla|Ga|Haw|Idaho|Ill|Ind|Iowa|Kan|Ky|La|Me|Md|Mass|Mich|Minn|Miss|Mo|Mont|Neb|Nev|N\\.\\s?H|N\\.\\s?J|N\\.\\s?M|N\\.\\s?Y|N\\.\\s?C|N\\.\\s?D|Ohio|Okla|Or|Pa|R\\.\\s?I|S\\.\\s?C|S\\.\\s?D|Tenn|Tex|Utah|Vt|Va|Wash|W\\.\\s?Va|Wis|Wyo|D\\.\\s?C|P\\.\\s?R|AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC";
  const stateTail = "(?:\\s*,\\s*(?:" + stateList + ")\\.?(?![A-Za-z]))";

  const agencyTail = "(?:\\s*,\\s*(?:(?:N\\.\\s?J|N\\.\\s?Y|U\\.\\s?S)\\.\\s+)?(?:Div\\.|Dep['’]t|Dept\\.|Bd\\.|Off\\.|Bureau|Office|Division|Department|Board|Comm['’]n)\\s+of(?:\\s+(?:the\\s+)?" + partyWord + "){1,4})";
  const corpOrLawFirm = "(?:" + agencyTail + "|" + lawFirmTail + "|" + stateTail + "?" + corpSuffix + "|" + stateTail + "|" + bareNameChain + ")?";
  const partyPat = partyBase + corpOrLawFirm + "(?:,?\\s+et\\s+al\\.?)?";
  const partyPatSecond = "(?:\\d+\\s+)?" + partyPat;

  const dockNoPat = "(?:(?:\\s*,)?\\s*No\\.?\\s+[\\w\\-:./]+)?";

  const apposPat = "(?:\\s*,\\s*an?\\s+[A-Za-z][^,]{0,40}?(?=\\s*,\\s*\\d))?";

  const captionLead = CAPTION_LEAD_SRC;

  const captionWord = "(?:" + partyWord + "|" + numRangeLead + "|\\d+(?![A-Za-z])|(?:of|the|and|for|by|in|on|to|a|an|de|del|la|el|ex|rel|et|al|&))";
  const singleCaption = captionLead + "(?:\\s+" + captionWord + "){1,15}" + corpSuffix + "?";

  const exRelCaption = partyWord + "(?:\\s+" + partyWord + "){0,3}\\s+ex\\s+rel\\.?(?:\\s+" + captionWord + "){1,6}";

  const localLead = "(?:\\bLocal\\s+(?:No\\.\\s*)?\\d[\\dA-Z\\-]*\\s*,\\s*(?=[A-Z]{2}))?";
  return new RegExp("((?:" + localLead + partyPat + "\\s+v\\.?\\s+" + partyPatSecond + ")|(?:" + singleCaption + ")|(?:" + exRelCaption + "))" + dockNoPat + apposPat + "(?:(?:\\s*,)?\\s+|\\s+\\((?=\\d))(" + reporterPat + ")" + parenPat + "?", "g");
}

function hasTrailingYearDelim(s) {
  return /[(\[][^)\]]*\d{4}[a-z]?[)\]]\s*$/.test(String(s || ""));
}

const _EXT_BODY_SRC =
  "(?:[,;]?\\s*\\d+(?!\\d)(?:\\s*[\\-\\u2013\\u2014]\\s*\\d+(?!\\d))?)*(?:[,;]\\s*\\d+\\s+(?!U\\.?\\s*S\\.?\\s*C|C\\.?\\s*F\\.?\\s*R)(?:[A-Za-z&](?:[A-Za-z.&']|\\d+(?=[A-Za-z.&']))*(?![A-Za-z.&'])\\s*)+(?:\\d{1,2}(?:d|th|st|nd|rd)(?![A-Za-z.&'\\d])\\s*)?\\d+(?!\\d)(?:[,;]\\s*\\d+(?!\\d)(?:\\s*[\\-\\u2013\\u2014]\\s*\\d+(?!\\d))?)*)*";
const _EXT_AHEAD_RE = new RegExp(
  "^(" + _EXT_BODY_SRC + ")\\s*([(\\[][^)\\]]{2,50}[)\\]])"
);

const _EXT_STAR_AHEAD_RE = new RegExp(
  "^([,;]\\s*at\\s+\\*\\d+(?:\\s*[\\-\\u2013\\u2014]\\s*\\*?\\d+)?" + _EXT_BODY_SRC + ")\\s*([(\\[][^)\\]]{0,46}\\d{4}[a-z]?[)\\]])"
);

const _EXT_BARE_PIN_RE = /^\s+\d{1,5}(?!\d)(?:\s*[^\d\sA-Za-z(),;]\s*\d{1,5}(?!\d))?(?!\s+(?:[A-Za-z][A-Za-z.&']*(?![A-Za-z.&'])\s*){1,4}\d)/;
function matchCiteExtension(rest) {
  const r = String(rest || "");

  const star = r.match(_EXT_STAR_AHEAD_RE);
  if (star) return { kind: "parallel", parallel: star[1].trim(), delim: star[2], raw: star[0] };
  const ahead = r.match(_EXT_AHEAD_RE);
  if (ahead) return { kind: "parallel", parallel: ahead[1].trim(), delim: ahead[2], raw: ahead[0] };
  const bare = r.match(_EXT_BARE_PIN_RE);
  if (bare) return { kind: "pin", raw: bare[0] };
  return null;
}

function extractCaseCitations(rawFlat, startBookmarkId) {
  const flat = sanitizeCiteDashes(rawFlat);
  const fullCiteRe = buildCitationRegex();
  const seen = new Map();
  const citations = [];
  let bookmarkCounter = typeof startBookmarkId === "number" ? startBookmarkId : 1000;
  let m;
  while ((m = fullCiteRe.exec(flat)) !== null) {
    let matchText = m[0].trim().replace(/,?\s*$/, "");

    const nyParen = (() => { const at = m[0].indexOf(m[2], m[1].length); return at > 0 && /\(\s*$/.test(m[0].slice(m[1].length, at)); })();
    const asCited = (s) => (nyParen ? String(s).replace(/\s*\(\s*(?=\d+\s)/, ", ").replace(/^(?:See\s+|see\s+)?In\s+(?=Matter\s+of\b)/, "") : s);
    const rest = flat.slice(m.index + m[0].length);

    if (!hasTrailingYearDelim(matchText)) {
      const ext = matchCiteExtension(rest);
      if (ext && ext.kind === "parallel") {
        matchText = matchText + (ext.parallel ? ", " + ext.parallel.replace(/^[,;]\s*/, "") : "") + " " + ext.delim;
      } else if (ext) {
        matchText = matchText.replace(/,?\s*$/, "") + "," + ext.raw;
      }
    }

    matchText = matchText.replace(/\s+/g, " ").replace(/\s+,/g, ",");

    const rawText = matchText;

    matchText = normalizeVDot(matchText);
    const canonical = canonicalize(asCited(matchText));
    if (canonical.length < 5) continue;

    const key = stripToaPincites(canonical).replace(/\s+/g, " ").toLowerCase();
    const dup = seen.get(key);
    if (dup) {
      if (matchText !== dup.matchText && (dup.altTexts || []).indexOf(matchText) === -1) {
        (dup.altTexts = dup.altTexts || []).push(matchText);
      }

      if (rawText !== dup.rawText && (dup.altRawTexts || []).indexOf(rawText) === -1) {
        (dup.altRawTexts = dup.altRawTexts || []).push(rawText);
      }
      continue;
    }

    const displayText = asCited(matchText).replace(SIGNAL_WORDS_RE, "").replace(/^[^A-Z0-9À-ÖØ-ÞĀ-ſ]+/, "").replace(/,?\s*$/, "").replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();

    const bookmarkName = "TOA_C_" + bookmarkCounter;
    const entry = { matchText, rawText, canonical, displayText, bookmarkName, bookmarkId: bookmarkCounter };
    seen.set(key, entry);
    citations.push(entry);
    bookmarkCounter++;
  }
  return { citations, nextBookmarkId: bookmarkCounter };
}

const CASE_NAME_ABBR = {
  "academy":"Acad.","accounting":"Acct.","administration":"Admin.","administrative":"Admin.",
  "administrator":"Adm'r","administratrix":"Adm'x","advertising":"Advert.","agricultural":"Agric.",
  "agriculture":"Agric.","alliance":"All.","alternative":"Alt.","aluminum":"Alum.","america":"Am.",
  "american":"Am.","and":"&","associate":"Assoc.","associates":"Assocs.","association":"Ass'n",
  "atlantic":"Atl.","authority":"Auth.","automobile":"Auto.","automotive":"Auto.","avenue":"Ave.",
  "bankruptcy":"Bankr.","board":"Bd.","british":"Brit.","broadcasting":"Broad.","brotherhood":"Bhd.",
  "brothers":"Bros.","building":"Bldg.","business":"Bus.","casualty":"Cas.","center":"Ctr.",
  "central":"Cent.","centre":"Ctr.","chemical":"Chem.","coalition":"Coal.","college":"Coll.",
  "commission":"Comm'n","commissioner":"Comm'r","committee":"Comm.","communications":"Commc'ns",
  "community":"Cmty.","communities":"Cmtys.","company":"Co.","compensation":"Comp.","consolidated":"Consol.","construction":"Constr.",
  "continental":"Cont'l","cooperative":"Coop.","corporation":"Corp.","correctional":"Corr.","defense":"Def.",
  "department":"Dep't","detention":"Det.","development":"Dev.","director":"Dir.","discount":"Disc.",
  "distribution":"Distrib.","distributor":"Distrib.","distributing":"Distrib.","district":"Dist.","division":"Div.",
  "east":"E.","eastern":"E.","economic":"Econ.","education":"Educ.","educational":"Educ.","electric":"Elec.",
  "electrical":"Elec.","electronic":"Elec.","electronics":"Elec.","employee":"Emp.","employees":"Emps.",
  "employer":"Emp.","employers":"Emps.","employment":"Emp.","engineer":"Eng'r","engineering":"Eng'g",
  "engineers":"Eng'rs","enterprise":"Enter.","enterprises":"Enters.","entertainment":"Ent.","environment":"Env't",
  "environmental":"Envtl.","equality":"Equal.","equipment":"Equip.","estate":"Est.","examiner":"Exam'r",
  "examiners":"Exam'rs","exchange":"Exch.","executive":"Exec.","executor":"Ex'r","executrix":"Ex'x","export":"Exp.",
  "federal":"Fed.","federation":"Fed'n","fidelity":"Fid.","finance":"Fin.","financial":"Fin.","foundation":"Found.",
  "general":"Gen.","government":"Gov't","group":"Grp.","guaranty":"Guar.","hospital":"Hosp.","hospitals":"Hosps.",
  "housing":"Hous.","importer":"Imp.","improvement":"Imp.","incorporated":"Inc.","indemnity":"Indem.",
  "independent":"Indep.","industrial":"Indus.","industries":"Indus.","industry":"Indus.","information":"Info.",
  "institute":"Inst.","institution":"Inst.","institutions":"Insts.","insurance":"Ins.","international":"Int'l",
  "investment":"Inv.","investments":"Invs.","investor":"Inv.","investors":"Invs.","junior":"Jr.","laboratories":"Labs.",
  "laboratory":"Lab.","liability":"Liab.","limited":"Ltd.","litigation":"Litig.","machine":"Mach.","machinery":"Mach.",
  "maintenance":"Maint.","management":"Mgmt.","manufacturer":"Mfr.","manufacturers":"Mfrs.","manufacturing":"Mfg.",
  "maritime":"Mar.","market":"Mkt.","marketing":"Mktg.","markets":"Mkts.","mechanical":"Mech.","medical":"Med.",
  "medicine":"Med.","memorial":"Mem'l","merchandise":"Merch.","merchant":"Merch.","metropolitan":"Metro.",
  "mortgage":"Mortg.","municipal":"Mun.","mutual":"Mut.","national":"Nat'l","natural":"Nat.","north":"N.",
  "northern":"N.","northeastern":"Ne.","northwestern":"Nw.","number":"No.","numbers":"Nos.","organization":"Org.",
  "organizations":"Orgs.","pacific":"Pac.","parkway":"Pkwy.","partnership":"P'ship","personal":"Pers.",
  "personnel":"Pers.","pharmaceutical":"Pharm.","pharmaceuticals":"Pharm.","preservation":"Pres.","probation":"Prob.",
  "product":"Prod.","production":"Prod.","products":"Prods.","professional":"Prof'l","property":"Prop.",
  "properties":"Props.","protection":"Prot.","public":"Pub.","publication":"Publ'n","publications":"Publ'ns",
  "publishing":"Publ'g","railroad":"R.R.","railway":"Ry.","refining":"Ref.","regional":"Reg'l","relations":"Rels.",
  "reproductive":"Reprod.","research":"Rsch.","resource":"Res.","resources":"Res.","restaurant":"Rest.",
  "retirement":"Ret.","road":"Rd.","saint":"St.","savings":"Sav.","school":"Sch.","schools":"Schs.","science":"Sci.",
  "sciences":"Scis.","securities":"Sec.","security":"Sec.","senior":"Sr.","service":"Serv.","services":"Servs.",
  "shareholder":"S'holder","shareholders":"S'holders","social":"Soc.","society":"Soc'y","south":"S.","southern":"S.",
  "southeastern":"Se.","southwestern":"Sw.","statistical":"Stat.","steamship":"S.S.","street":"St.",
  "subcommittee":"Subcomm.","surety":"Sur.","system":"Sys.","systems":"Sys.","technology":"Tech.",
  "telecommunications":"Telecomms.","telephone":"Tel.","temporary":"Temp.","township":"Twp.",
  "transcontinental":"Transcon.","transportation":"Transp.","trustee":"Tr.","trustees":"Trs.","turnpike":"Tpk.",
  "university":"Univ.","utility":"Util.","west":"W.","western":"W.",
};
const _SMALL_WORDS = new Set(["of","the","a","an","in","on","for","to","at","by"]);
const _ENTITY_WORD = /^(inc|corp|co|llc|llp|lp|ltd|bank|city|county|state|united|people|commonwealth|estate|trust|gov|department|board|university|company|corporation|incorporated|national|authority|district|comm|fund|group|holdings|systems|services|partners|capital|bureau|office|agency|council|union|church|hospital|school|college|institute|found|found\.|n\.a)$/i;

const _GEO_ENTITY = new Set(["usa","us","america","uk","eu","un"]);

function _fmtNameWord(w, isFirst, allCaps) {
  if (/^v\.?$/i.test(w)) return "v.";
  const mp = w.match(/^([^.,;:)\]]*)([.,;:)\]]*)$/) || [w, w, ""];
  const core = mp[1], punct = mp[2] || "";
  const key = core.toLowerCase();

  if (core.length === 1 && /[A-Za-z]/.test(core)) return core.toUpperCase() + punct;
  if (CASE_NAME_ABBR[key] != null) return CASE_NAME_ABBR[key] + punct;
  if (!isFirst && _SMALL_WORDS.has(key)) return key + punct;
  let out = core;
  if (allCaps && /[A-Za-z]/.test(core)) out = core.charAt(0).toUpperCase() + core.slice(1).toLowerCase();
  if (isFirst && out) out = out.charAt(0).toUpperCase() + out.slice(1);
  return out + punct;
}

function _sideNeedsAi(side) {
  const words = side.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  if (side.includes("&") || /\bof\b/i.test(side)) return false;
  const lc = words.map(x => x.toLowerCase().replace(/[.,]/g, ""));
  if (lc.some(k => CASE_NAME_ABBR[k] != null || _ENTITY_WORD.test(k))) return false;

  if (lc.some(k => _GEO_ENTITY.has(k) || /['’][a-z]{1,2}$/.test(k))) return false;
  return true;
}

function formatCaseNameBluebook(raw) {
  if (!raw) return { name: "", needsAi: false };
  let s = normalizeVDot(String(raw).replace(/\s+/g, " ").trim());
  const hadEtAl = /\bet\s+al\.?/i.test(s) || /;|,\s+[A-Z]/.test(s.replace(/,\s*(inc|llc|co|corp|ltd|n\.a|jr|sr)\.?/gi, ""));
  s = s.replace(/,?\s*et\s+al\.?/gi, "").replace(/\s+/g, " ").trim();

  const _noV = s.replace(/\bv\.?\b/gi, "");
  const allCaps = /[A-Z]/.test(_noV) && !/[a-z]/.test(_noV);

  let lead = "";
  const leadM = s.match(/^(in re|ex parte|in the matter of)\b\s*/i);
  if (leadM) {
    const map = { "in re": "In re", "ex parte": "Ex parte", "in the matter of": "In the Matter of" };
    lead = map[leadM[1].toLowerCase()] + " ";
    s = s.slice(leadM[0].length);
  }

  const sides = s.split(/\s+v\.\s+/i);
  const fmtSide = (side) => side.split(" ").filter(Boolean).map((w, i) => _fmtNameWord(w, i === 0, allCaps)).join(" ");
  const name = (lead + sides.map(fmtSide).join(" v. ")).replace(/\s+/g, " ").trim();
  const needsAi = hadEtAl || sides.some(_sideNeedsAi);
  return { name, needsAi };
}

function detectCiteStyle(text) {
  const t = String(text == null ? "" : text);
  if (!t.trim()) return "bluebook";
  const count = (re) => { const m = t.match(re); return m ? m.length : 0; };
  let ny = 0, nj = 0;

  ny += 2 * count(/\b\d{1,4}\s+N\.?\s?Y\.?\s?(?:2d|3d|S\.?\s?(?:2d|3d)?)\b/gi);
  ny += 2 * count(/\b\d{1,4}\s+A\.?\s?D\.?\s?[23]d\b/gi);
  ny += 2 * count(/\b\d{1,4}\s+Misc\.?\s?[23]d\b/gi);
  ny += count(/\bC\.?P\.?L\.?R\.?\b/g);
  nj += 2 * count(/\b\d{1,4}\s+N\.?\s?J\.?\s+(?:Super\.?\s+)?\d/gi);
  nj += 2 * count(/\bN\.?J\.?S\.?A\.?\b/g);
  nj += count(/\bN\.?J\.?A\.?C\.?\b/g);

  ny += count(/\[[^\]]{0,60}(?:1[789]|20)\d{2}[a-z]?\]/g);
  if (ny === 0 || ny === nj) return nj > ny ? "nj" : "bluebook";
  return ny > nj ? "ny" : "nj";
}

const _NAME_NOISE = new Set(("v vs versus of the and a an in re ex rel et al on for by at to from de del la el le " +
  "matter estate application petition people state states united commonwealth city county town village borough township " +
  "inc incorporated corp corporation co company cos ltd limited llc llp lp plc pllc pc pa na nv sa assn association assocs associates " +
  "jr sr dept department bd board comm commission commr commissioner sec secretary dir director admin administrator " +
  "trustee trustees ins insurance bank trust mutual group holdings partners enterprises industries international intl natl national " +
  "america american union local no number dba aka fka doe does john jane").split(/\s+/));
function caseNameWords(name) {
  const words = String(name || "").toLowerCase().replace(/&/g, " and ").replace(/['’]s\b/g, "")
    .split(/[^a-zà-öø-ÿ]+/).filter((w) => w.length >= 3 && !_NAME_NOISE.has(w));
  return Array.from(new Set(words));
}

const _V_SPLIT = /\s+(?:v\.?|vs\.?|versus)\s+/i;
function caseNamesAgree(written, database) {
  const a = caseNameWords(written), b = caseNameWords(database);
  if (!a.length || !b.length) return true;
  const fits = (w) => b.some((x) => w === x || x.startsWith(w) || w.startsWith(x));
  if (!a.some(fits)) return false;
  const sides = String(written || "").split(_V_SPLIT);
  if (sides.length !== 2 || String(database || "").split(_V_SPLIT).length < 2) return true;

  return sides.every((side) => {
    const words = caseNameWords(String(side).replace(/\b[A-Z]{2,5}\b/g, " "));
    return !words.length || words.some(fits);
  });
}

function writtenCaseName(cite) {
  const s = String(cite || "").trim();
  const m = s.match(/(\d+)\s+([A-Za-z][A-Za-z0-9.\s]*?)\s+(\d+)(?:[,\s(]|$)/);
  if (!m) return "";
  return s.slice(0, m.index).replace(/[\s,]+$/, "").trim();
}

const _citationsApi = {
  stripInvisible,
  detectCiteStyle,
  caseNameWords,
  caseNamesAgree,
  writtenCaseName,
  sanitizeCiteDashes,
  normalizeCitation,
  stripToaPincites,
  normalizeVDot,
  nyCiteCandidates,
  nyAlternateSpellings,
  splitCaseName,
  canonicalize,
  buildCitationRegex,
  reportersSource,
  extractCaseCitations,
  formatCaseNameBluebook,
  hasTrailingYearDelim,
  matchCiteExtension,
  SIGNAL_WORDS_RE,
  CAPTION_LEAD_SRC,
  CAPTION_LEAD_RE,
};

if (typeof module !== "undefined" && module.exports) module.exports = _citationsApi;
if (typeof window !== "undefined") window.Citations = _citationsApi;
