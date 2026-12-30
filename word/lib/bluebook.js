/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/bluebook.js. Do not edit. */


(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpusBluebook = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const BLUEBOOK_REPORTERS = {

    "us": "U.S.", "sct": "S. Ct.", "led": "L. Ed.", "led2d": "L. Ed. 2d",

    "f": "F.", "f2d": "F.2d", "f3d": "F.3d", "f4th": "F.4th",
    "fsupp": "F. Supp.", "fsupp2d": "F. Supp. 2d", "fsupp3d": "F. Supp. 3d",
    "fappx": "F. App'x",
    "frd": "F.R.D.", "br": "B.R.", "fedcl": "Fed. Cl.", "clct": "Cl. Ct.",
    "tc": "T.C.", "tcm": "T.C.M.",

    "a": "A.", "a2d": "A.2d", "a3d": "A.3d",
    "p": "P.", "p2d": "P.2d", "p3d": "P.3d",
    "ne": "N.E.", "ne2d": "N.E.2d", "ne3d": "N.E.3d",
    "nw": "N.W.", "nw2d": "N.W.2d", "nw3d": "N.W.3d",
    "sw": "S.W.", "sw2d": "S.W.2d", "sw3d": "S.W.3d",
    "so": "So.", "so2d": "So. 2d", "so3d": "So. 3d",

    "ny": "N.Y.", "ny2d": "N.Y.2d", "ny3d": "N.Y.3d",
    "nys": "N.Y.S.", "nys2d": "N.Y.S.2d", "nys3d": "N.Y.S.3d",
    "ad": "A.D.", "ad2d": "A.D.2d", "ad3d": "A.D.3d",
    "misc": "Misc.", "misc2d": "Misc. 2d", "misc3d": "Misc. 3d",

    "nj": "N.J.", "njsuper": "N.J. Super.",

    "cal": "Cal.", "cal2d": "Cal. 2d", "cal3d": "Cal. 3d", "cal4th": "Cal. 4th", "cal5th": "Cal. 5th",
    "calapp": "Cal. App.", "calapp2d": "Cal. App. 2d", "calapp3d": "Cal. App. 3d",
    "calapp4th": "Cal. App. 4th", "calapp5th": "Cal. App. 5th",
    "calrptr": "Cal. Rptr.", "calrptr2d": "Cal. Rptr. 2d", "calrptr3d": "Cal. Rptr. 3d",

    "ill": "Ill.", "ill2d": "Ill. 2d",
    "mass": "Mass.", "wis": "Wis.", "wis2d": "Wis. 2d",
    "pa": "Pa.", "ohiost": "Ohio St.", "ohiost2d": "Ohio St. 2d", "ohiost3d": "Ohio St. 3d",
    "mich": "Mich.",

    "wl": "WL", "lexis": "LEXIS",
  };

  const BLUEBOOK_COURTS = {

    "1stcir": "1st Cir.", "2dcir": "2d Cir.", "2ndcir": "2d Cir.",
    "3dcir": "3d Cir.", "3rdcir": "3d Cir.",
    "4thcir": "4th Cir.", "5thcir": "5th Cir.", "6thcir": "6th Cir.",
    "7thcir": "7th Cir.", "8thcir": "8th Cir.", "9thcir": "9th Cir.",
    "10thcir": "10th Cir.", "11thcir": "11th Cir.",
    "dccir": "D.C. Cir.", "fedcir": "Fed. Cir.",

    "sdny": "S.D.N.Y.", "edny": "E.D.N.Y.", "ndny": "N.D.N.Y.", "wdny": "W.D.N.Y.",

    "dnj": "D.N.J.",

    "sdfla": "S.D. Fla.", "sdfl": "S.D. Fla.",
    "mdfla": "M.D. Fla.", "mdfl": "M.D. Fla.",
    "ndfla": "N.D. Fla.", "ndfl": "N.D. Fla.",

    "mdga": "M.D. Ga.", "sdga": "S.D. Ga.", "ndga": "N.D. Ga.",
    "ddc": "D.D.C.",
    "ndil": "N.D. Ill.", "ndill": "N.D. Ill.", "sdill": "S.D. Ill.", "cdill": "C.D. Ill.",
    "ndcal": "N.D. Cal.", "edcal": "E.D. Cal.", "sdcal": "S.D. Cal.", "cdcal": "C.D. Cal.",
    "dmass": "D. Mass.", "dconn": "D. Conn.", "dmd": "D. Md.",
    "edva": "E.D. Va.", "wdva": "W.D. Va.",
    "edpa": "E.D. Pa.", "wdpa": "W.D. Pa.", "mdpa": "M.D. Pa.",
    "edtex": "E.D. Tex.", "ndtex": "N.D. Tex.", "sdtex": "S.D. Tex.", "wdtex": "W.D. Tex.",

    "appdiv": "App. Div.", "appdiv2dept": "App. Div. 2d Dep't",
    "ctapp": "Ct. App.", "supct": "Sup. Ct.",
    "civct": "Civ. Ct.", "crimct": "Crim. Ct.", "famct": "Fam. Ct.", "surrct": "Surr. Ct.",

    "ny": "N.Y.", "nj": "N.J.", "fla": "Fla.", "cal": "Cal.",
  };

  function bluebookReporter(token) {
    const key = String(token).toLowerCase().replace(/[^a-z0-9]/g, "");
    return BLUEBOOK_REPORTERS[key] || token;
  }
  function bluebookCourt(token) {
    const key = String(token).toLowerCase().replace(/[^a-z0-9]/g, "");
    return BLUEBOOK_COURTS[key] || token;
  }

  const BLUEBOOK_MONTHS = {
    "january": "Jan.", "jan": "Jan.", "february": "Feb.", "feb": "Feb.",
    "march": "Mar.", "mar": "Mar.", "april": "Apr.", "apr": "Apr.",
    "may": "May", "june": "June", "jun": "June", "july": "July", "jul": "July",
    "august": "Aug.", "aug": "Aug.", "september": "Sept.", "sept": "Sept.", "sep": "Sept.",
    "october": "Oct.", "oct": "Oct.", "november": "Nov.", "nov": "Nov.", "december": "Dec.", "dec": "Dec.",
  };
  function bluebookMonth(token) {
    const key = String(token).toLowerCase().replace(/\.$/, "");
    return BLUEBOOK_MONTHS[key] || token;
  }

  const BLUEBOOK_T6 = {
    "academy":"Acad.","accounting":"Acct.","administration":"Admin.","administrative":"Admin.",
    "administrator":"Adm'r","administratrix":"Adm'x","advertising":"Advert.",
    "agricultural":"Agric.","agriculture":"Agric.","alliance":"All.","alternative":"Alt.",
    "aluminum":"Alum.","america":"Am.","american":"Am.","and":"&","associate":"Assoc.",
    "associates":"Assocs.","association":"Ass'n","atlantic":"Atl.","authority":"Auth.","automobile":"Auto.",
    "automotive":"Auto.","avenue":"Ave.","bankruptcy":"Bankr.","board":"Bd.","british":"Brit.",
    "broadcasting":"Broad.","brotherhood":"Bhd.","brothers":"Bros.","building":"Bldg.","business":"Bus.",
    "casualty":"Cas.","center":"Ctr.","central":"Cent.","centre":"Ctr.","chemical":"Chem.",
    "coalition":"Coal.","college":"Coll.","commission":"Comm'n","commissioner":"Comm'r","committee":"Comm.",
    "communications":"Commc'ns","community":"Cmty.","company":"Co.","compensation":"Comp.",
    "consolidated":"Consol.","construction":"Constr.","continental":"Cont'l","cooperative":"Coop.",
    "corporation":"Corp.","correctional":"Corr.","defense":"Def.","department":"Dep't","detention":"Det.",
    "development":"Dev.","director":"Dir.","discount":"Disc.","distribution":"Distrib.",
    "distributor":"Distrib.","distributing":"Distrib.","district":"Dist.","division":"Div.",
    "east":"E.","eastern":"E.","economic":"Econ.","education":"Educ.","educational":"Educ.",
    "electric":"Elec.","electrical":"Elec.","electronic":"Elec.","electronics":"Elec.",
    "employee":"Emp.","employees":"Emps.","employer":"Emp.","employers":"Emps.","employment":"Emp.",
    "engineer":"Eng'r","engineering":"Eng'g","engineers":"Eng'rs","enterprise":"Enter.",
    "enterprises":"Enters.","entertainment":"Ent.","environment":"Env't","environmental":"Envtl.",
    "equality":"Equal.","equipment":"Equip.","estate":"Est.","examiner":"Exam'r","examiners":"Exam'rs",
    "exchange":"Exch.","executive":"Exec.","executor":"Ex'r","executrix":"Ex'x","export":"Exp.",
    "federal":"Fed.","federation":"Fed'n","fidelity":"Fid.","finance":"Fin.","financial":"Fin.",
    "foundation":"Found.","general":"Gen.","government":"Gov't","group":"Grp.","guaranty":"Guar.",
    "hospital":"Hosp.","hospitals":"Hosps.","housing":"Hous.","importer":"Imp.","improvement":"Imp.",
    "incorporated":"Inc.","indemnity":"Indem.","independent":"Indep.","industrial":"Indus.",
    "industries":"Indus.","industry":"Indus.","information":"Info.","institute":"Inst.",
    "institution":"Inst.","institutions":"Insts.","insurance":"Ins.","international":"Int'l",
    "investment":"Inv.","investments":"Invs.","investor":"Inv.","investors":"Invs.","junior":"Jr.",
    "laboratories":"Labs.","laboratory":"Lab.","liability":"Liab.","limited":"Ltd.","litigation":"Litig.",
    "machine":"Mach.","machinery":"Mach.","maintenance":"Maint.","management":"Mgmt.","manufacturer":"Mfr.",
    "manufacturers":"Mfrs.","manufacturing":"Mfg.","maritime":"Mar.","market":"Mkt.","marketing":"Mktg.",
    "markets":"Mkts.","mechanical":"Mech.","medical":"Med.","medicine":"Med.","memorial":"Mem'l",
    "merchandise":"Merch.","merchant":"Merch.","metropolitan":"Metro.","mortgage":"Mortg.","municipal":"Mun.",
    "mutual":"Mut.","national":"Nat'l","natural":"Nat.","north":"N.","northern":"N.","northeastern":"Ne.",
    "northwestern":"Nw.","number":"No.","numbers":"Nos.","organization":"Org.","organizations":"Orgs.",
    "pacific":"Pac.","parkway":"Pkwy.","partnership":"P'ship","personal":"Pers.","personnel":"Pers.",
    "pharmaceutical":"Pharm.","pharmaceuticals":"Pharm.","preservation":"Pres.","probation":"Prob.",
    "product":"Prod.","production":"Prod.","products":"Prods.","professional":"Prof'l","property":"Prop.",
    "properties":"Props.","protection":"Prot.","public":"Pub.","publication":"Publ'n","publications":"Publ'ns",
    "publishing":"Publ'g","railroad":"R.R.","railway":"Ry.","refining":"Ref.","regional":"Reg'l",
    "relations":"Rels.","reproductive":"Reprod.","research":"Rsch.","resource":"Res.","resources":"Res.",
    "restaurant":"Rest.","retirement":"Ret.","road":"Rd.","saint":"St.","savings":"Sav.","school":"Sch.",
    "schools":"Schs.","science":"Sci.","sciences":"Scis.","securities":"Sec.","security":"Sec.",
    "senior":"Sr.","service":"Serv.","services":"Servs.","shareholder":"S'holder","shareholders":"S'holders",
    "social":"Soc.","society":"Soc'y","south":"S.","southern":"S.","southeastern":"Se.","southwestern":"Sw.",
    "statistical":"Stat.","steamship":"S.S.","street":"St.","subcommittee":"Subcomm.","surety":"Sur.",
    "system":"Sys.","systems":"Sys.","technology":"Tech.","telecommunications":"Telecomms.","telephone":"Tel.",
    "temporary":"Temp.","township":"Twp.","transcontinental":"Transcon.","transportation":"Transp.",
    "trustee":"Tr.","trustees":"Trs.","turnpike":"Tpk.","university":"Univ.","utility":"Util.",
    "west":"W.","western":"W."
  };

  const T6_STATE = /^(?:(?:North|South)\s+(?:Carolina|Dakota)|West\s+Virginia)\b/;
  function t6CaseName(name) {
    if (!name) return name;
    const str = String(name);
    return str.replace(/[A-Za-z][A-Za-z'’\-&]*\.?/g, (token, at) => {
      if (T6_STATE.test(str.slice(at, at + 16))) return token;
      const cleaned = token.toLowerCase().replace(/\.$/, "").replace(/’/g, "'");
      if (Object.prototype.hasOwnProperty.call(BLUEBOOK_T6, cleaned)) {
        return BLUEBOOK_T6[cleaned];
      }
      return token;
    });
  }

  function replaceYearParens(s, fn) {
    return s.replace(/\(([^()]*)\)/g, (full, content) => {
      const t = content.trimEnd();
      const ym = /(?:1[789]|20)\d{2}[a-z]?$/.exec(t);
      if (!ym) return full;
      return fn(t.slice(0, ym.index).trim(), ym[0]);
    });
  }

  function toBluebookCitation(cite) {
    if (!cite) return cite;
    let out = String(cite);
    out = out.replace(/[‘’]/g, "'");
    out = out.replace(/([A-Za-z.\)])\s+v(\s+[A-Z0-9])/g, "$1 v.$2");
    const reporterPat = /(\d+)\s+([A-Za-z][A-Za-z0-9.'\s]*?)\s+(\d+)(?=[,\s().\-\[\]]|$)/g;
    out = out.replace(reporterPat, (_full, vol, reporter, page) => {
      return vol + " " + bluebookReporter(reporter) + " " + page;
    });
    out = replaceYearParens(out, (inner, year) => {
      let courtTrim = String(inner).trim().replace(/,$/, "");
      if (!courtTrim) return "(" + year + ")";

      let datePart = "";
      const dateMatch = courtTrim.match(/^(.*?)[,\s]+([A-Za-z]{3,9}\.?)\s+(\d{1,2})$/);
      if (dateMatch) {
        courtTrim = dateMatch[1].trim().replace(/,$/, "");
        datePart = " " + bluebookMonth(dateMatch[2]) + " " + dateMatch[3] + ",";
      }
      if (!courtTrim) return "(" + (datePart.trim() + " " + year).trim() + ")";
      return "(" + bluebookCourt(courtTrim) + datePart + " " + year + ")";
    });
    return out;
  }

  function toBluebookSection(s, opts) {
    if (!s) return s;
    const prose = !!(opts && opts.prose);
    let out = prose ? String(s) : String(s).replace(/[‘’]/g, "'");

    if (!prose) out = out.replace(/^\s*(?:N\.?\s*Y\.?\s+)?CLS\s+/i, "");

    if (!prose) {
      out = out.replace(/\bSection\s+(?=\d)/g, "§ ");
      out = out.replace(/\bSec\.\s+(?=\d)/g, "§ ");
    }

    out = out.replace(/§\s*(\d)/g, "§ $1");

    if (prose) {
      out = out.replace(/\bCPLR\b\.?(?!\w)/g, "C.P.L.R.");
      out = out.replace(/\bNJSA\b\.?(?!\w)/g, "N.J.S.A.");
      out = out.replace(/\bNYCRR\b\.?(?!\w)/g, "N.Y.C.R.R.");
    }
    out = out.replace(/\bFRCP\b/g, "Fed. R. Civ. P.");
    out = out.replace(/\bFRCrP\b/g, "Fed. R. Crim. P.");
    out = out.replace(/\bFRAP\b/g, "Fed. R. App. P.");
    out = out.replace(/\bFRBP\b/g, "Fed. R. Bankr. P.");
    out = out.replace(/\bFRE\b/g, "Fed. R. Evid.");

    out = out.replace(/\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+Civ\.?\s+Proc?\.?\s+R\.?\s*(\d)/gi, "Fed. R. Civ. P. $1");
    out = out.replace(/\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+Crim\.?\s+Proc?\.?\s+R\.?\s*(\d)/gi, "Fed. R. Crim. P. $1");
    out = out.replace(/\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+App\.?\s+Proc?\.?\s+R\.?\s*(\d)/gi, "Fed. R. App. P. $1");
    out = out.replace(/\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+(?:Bankr|Bnkr)\.?\s+Proc?\.?\s+R\.?\s*(\d)/gi, "Fed. R. Bankr. P. $1");
    out = out.replace(/\bUSCS\s+Fed\.?\s+R(?:ules?)?\.?\s+Evid\.?\s+R\.?\s*(\d)/gi, "Fed. R. Evid. $1");

    out = out.replace(/\bFed\.?\s+R\.?\s+Civ\.?\s+P\.?(?=\s+\d|\s*$|\s+\d)/g, "Fed. R. Civ. P.");
    out = out.replace(/\bFed\.?\s+R\.?\s+Crim\.?\s+P\.?(?=\s+\d|\s*$|\s+\d)/g, "Fed. R. Crim. P.");
    out = out.replace(/\bFed\.?\s+R\.?\s+App\.?\s+P\.?(?=\s+\d|\s*$|\s+\d)/g, "Fed. R. App. P.");
    out = out.replace(/\bFed\.?\s+R\.?\s+Bankr\.?\s+P\.?(?=\s+\d|\s*$|\s+\d)/g, "Fed. R. Bankr. P.");
    out = out.replace(/\bFed\.?\s+R\.?\s+Evid\.?(?=\s+\d|\s*$|\s+\d)/g, "Fed. R. Evid.");

    out = out.replace(/\bU\s*\.?\s*S\s*\.?\s*C\s*\.?\s*A\.?(?=\s|§|\d|$)/g, "U.S.C.A.");
    out = out.replace(/\bU\s*\.?\s*S\s*\.?\s*C\s*\.?\s*S\.?(?=\s|§|\d|$)/g, "U.S.C.S.");
    out = out.replace(/\bU\s*\.?\s*S\s*\.?\s*C\.?(?=\s|§|\d|$)/g, "U.S.C.");

    out = out.replace(/\bN\s*\.?\s*J\s*\.?\s*S\s*\.?\s*A\.?(?=\s|§|\d|$)/g, "N.J.S.A.");
    out = out.replace(/\bN\.?\s*J\.?\s*Stat\.?\s+Ann\.?(?=\s|§|\d|$)/g, "N.J. Stat. Ann.");
    out = out.replace(/\bC\s*\.?\s*P\s*\.?\s*L\s*\.?\s*R\.?(?=\s|§|\d|$)/g, "C.P.L.R.");

    out = out.replace(/\bN\s*\.?\s*J\s*\.?\s*R\s*\.?\s*E\.?(?=\s*\d)/g, "N.J.R.E.");
    out = out.replace(/\bN\.?\s*J\.?\s+R\.?\s+Evid\.?(?=\s*\d)/g, "N.J.R.E.");

    out = out.replace(/\bFla\.?\s+R\.?\s+Civ\.?\s+P\.?(?=\s|\d|$)/g, "Fla. R. Civ. P.");
    out = out.replace(/\bFla\.?\s+R\.?\s+Crim\.?\s+P\.?(?=\s|\d|$)/g, "Fla. R. Crim. P.");
    out = out.replace(/\bFla\.?\s+R\.?\s+App\.?\s+P\.?(?=\s|\d|$)/g, "Fla. R. App. P.");
    out = out.replace(/\bFla\.?\s+R\.?\s+Jud\.?\s+Admin\.?(?=\s|\d|$)/g, "Fla. R. Jud. Admin.");
    out = out.replace(/\bFla\.?\s+R\.?\s+Evid\.?(?=\s|\d|$)/g, "Fla. R. Evid.");

    out = out.replace(/\bFla\.?\s+Stat\.?(?=\s|§|\d|$)/g, "Fla. Stat.");

    out = out.replace(/\bN\s*\.?\s*Y\s*\.?\s*C\s*\.?\s*R\s*\.?\s*R\.?(?=\s|§|\d|$)/g, "N.Y.C.R.R.");

    out = out.replace(/\bN\.?\s*Y\.?\s+Penal\s+Law(?=\s|§|\d|$)/g, "N.Y. Penal Law");
    out = out.replace(/\bN\.?\s*Y\.?\s+Gen\.?\s+Bus\.?\s+Law(?=\s|§|\d|$)/g, "N.Y. Gen. Bus. Law");
    out = out.replace(/\bN\.?\s*Y\.?\s+Veh\.?\s+(?:&|and)\s+Traf\.?\s+Law(?=\s|§|\d|$)/g, "N.Y. Veh. & Traf. Law");
    out = out.replace(/\bN\.?\s*Y\.?\s+Exec\.?\s+Law(?=\s|§|\d|$)/g, "N.Y. Exec. Law");
    out = out.replace(/\bN\.?\s*Y\.?\s+Lab\.?\s+Law(?=\s|§|\d|$)/g, "N.Y. Lab. Law");
    out = out.replace(/\bN\.?\s*Y\.?\s+Real\s+Prop\.?\s+Law(?=\s|§|\d|$)/g, "N.Y. Real Prop. Law");

    if (!prose) out = out.replace(/\bRule\s+(?=\d+:\d)/g, "R. ");

    out = out.replace(/\b(U\.S\.C\.(?:A\.|S\.)?|N\.J\.S\.A\.|C\.P\.L\.R\.|N\.Y\.C\.R\.R\.|Fla\. Stat\.|N\.Y\. Penal Law|N\.Y\. Gen\. Bus\. Law|N\.Y\. Veh\. & Traf\. Law|N\.Y\. Exec\. Law|N\.Y\. Lab\. Law|N\.Y\. Real Prop\. Law)\s+(?=\d)/g, "$1 § ");

    if (!prose) out = out.replace(/§\s*§\s*/g, "§ ");

    if (prose) out = out.replace(/(§\s?[0-9A-Za-z](?:[0-9A-Za-z:.\-]*[0-9A-Za-z])?|\b(?:Fed\. R\. (?:Civ|Crim|App)\. P\.|Fed\. R\. Evid\.|R\.|Rule)\s+[0-9](?:[0-9:.\-]*[0-9])?)((?:\s+\((?:[0-9]{1,3}|[a-z]{1,2}|[ivx]{1,4}|[A-Z])\))+)/g,
      (all, head, subs) => head + subs.replace(/\s+/g, ""));
    return out;
  }

  function applyNyBrackets(out) {
    out = replaceYearParens(out, (inner, year) => "[" + inner + " " + year + "]");

    out = out.replace(/\[\s+/g, "[").replace(/(?<!\s)\s+\]/g, "]");
    return out;
  }

  function toShortFormCanon(cite, mode) {
    const s = String(cite == null ? "" : cite).trim();
    if (!s || / v\.?\s/i.test(s)) return null;
    const m = s.match(/^(.+?),\s*(\d{1,4})\s+(.+?)\s+(at\s+)?(\d{1,4}(?:\s*[-\u2013]\s*\d{1,4})?)\s*$/i);
    if (!m) return null;
    const name = m[1].trim().replace(/,$/, "");
    const vol = m[2], rep = m[3].trim(), hasAt = !!m[4];
    const page = m[5].replace(/\s*[-\u2013]\s*/, "-");
    if (!name || /^\d+$/.test(name)) return null;

    let repCanon = rep;
    try {
      const probe = "A v. B, " + vol + " " + rep + " " + page.split("-")[0] + " (2000)";
      const canonFull = toGridCanon(probe, "case", mode);
      const mm = canonFull.match(/^A v\.? B,\s*\d{1,4}\s+(.+?)\s+\d/);
      if (mm && mm[1]) repCanon = mm[1].trim();
    } catch (_) {}
    return t6CaseName(name).replace(/,$/, "") + ", " + vol + " " + repCanon + (hasAt ? " at " : " ") + page;
  }

  function toGridCanonical(cite, mode) {
    const sf = toShortFormCanon(cite, mode);
    if (sf) return sf;
    let out = toBluebookCitation(cite);
    if (mode === "ny") out = applyNyBrackets(out);
    return out;
  }

  function toGridCanon(citation, kind, mode) {
    const probe = String(citation == null ? "" : citation).trim();
    if (kind === "statute" || kind === "rule") return toBluebookSection(probe);
    const sf = toShortFormCanon(probe, mode);
    if (sf) return sf;
    let out = toBluebookCitation(probe);

    const nm = out.match(/^([\s\S]+? v\.? [\s\S]+?)(,\s+\d+\s+[A-Z][\s\S]*)$/);
    if (nm) out = t6CaseName(nm[1].trim().replace(/,$/, "")) + nm[2];
    if ((mode || "bluebook") === "ny") out = applyNyBrackets(out);
    return out;
  }

  function detectCiteStyle(text) {
    const s = String(text == null ? "" : text);
    if (!s) return null;
    const nyRe = /\bN\.?\s?Y\.?\s?S?\.?\s?[23]d\b|\bApp\.?\s?Div\.?|\bA\.?\s?D\.?\s?[23]d\b|\bMisc\.?\s?[23]?d?\b|\bCPLR\b|\bNYCRR\b|\bN\.\s?Y\.\s?S\.\s?[23]d\b|\bN\.\s?Y\.(?=\s)/g;
    const njRe = /\bN\.?\s?J\.?\s?Super\.?|\bN\.?\s?J\.?\s?[23]?d?\b|\bN\.\s?J\.\s?S\.\s?A\.|\bN\.\s?J\.\s?A\.\s?C\.|\bN\.\s?J\.\s?Ct\.\s?R\.|\bN\.\s?J\.\s?R\.\s?E\./g;
    let ny = (s.match(nyRe) || []).length;
    const nj = (s.match(njRe) || []).length;

    if (/\d\s*\[\s*(?:1[789]|20)\d\d\s*\]/.test(s)) ny += 2;
    if (ny === 0 && nj === 0) return null;
    if (ny > nj) return "ny";
    if (nj > ny) return "nj";
    return null;
  }

  return {
    toBluebookCitation,
    toBluebookSection,
    detectCiteStyle,
    t6CaseName,
    toGridCanonical,
    toGridCanon,
    toShortFormCanon,

    t6Abbreviations: function () {
      const out = new Set();
      for (const k in BLUEBOOK_T6) {
        if (!Object.prototype.hasOwnProperty.call(BLUEBOOK_T6, k)) continue;
        out.add(String(BLUEBOOK_T6[k]).replace(/\.$/, "").toLowerCase());
      }

      for (const extra of ["inc", "ltd", "llc", "llp", "lp", "plc", "pllc", "na", "nv", "sa", "pc", "pa", "co"]) out.add(extra);
      return out;
    },
  };
});
