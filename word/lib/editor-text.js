/* Opus Juris Word. COPIED by scripts/build-word.js from the desktop app's lib/editor-text.js. Do not edit. */


(function () {
  "use strict";

  var LIST_INDENT_MAX = 4;

  var _cc = String.fromCharCode;
  var NAMED = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    mdash: _cc(0x2014), ndash: _cc(0x2013), hellip: _cc(0x2026),
    lsquo: _cc(0x2018), rsquo: _cc(0x2019), ldquo: _cc(0x201c), rdquo: _cc(0x201d),
    sect: _cc(0xa7), para: _cc(0xb6), deg: _cc(0xb0)
  };
  function decodeEntities(s) {
    return String(s == null ? "" : s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (m, body) {
      if (body.charAt(0) === "#") {
        var code = body.charAt(1) === "x" || body.charAt(1) === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
        if (!isNaN(code) && code > 0 && code <= 0x10ffff) {
          try { return String.fromCodePoint(code); } catch (_) { return m; }
        }
        return m;
      }
      var named = NAMED[body.toLowerCase()];
      return named != null ? named : m;
    });
  }

  var BLOCK = {
    p: 1, div: 1, li: 1, tr: 1, blockquote: 1, pre: 1,
    h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1
  };

  function isFakeBold(attrs) {
    var m = /font-weight\s*:\s*([a-z0-9]+)/i.exec(attrs || "");
    if (!m) return false;
    return /^(normal|lighter|100|200|300|400|500)$/i.test(m[1]);
  }

  function htmlToText(html) {
    if (html == null) return "";
    var tokens = String(html).replace(/\r/g, "").split(/(<[^>]+>)/);
    var out = [];
    var boldStack = [];
    var realBoldDepth = 0;
    var italicDepth = 0;
    var underlineDepth = 0;
    var listStack = [];
    var groupSeq = 0;

    function atNewline() {
      if (!out.length) return true;
      var last = out[out.length - 1];
      return last.length === 0 || last.charAt(last.length - 1) === "\n";
    }
    function pushNewline() { if (!atNewline()) out.push("\n"); }

    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (!tk) continue;
      if (tk.charAt(0) !== "<") { out.push(decodeEntities(tk)); continue; }

      var mt = /^<\s*(\/?)\s*([a-zA-Z0-9]+)([^>]*)>$/.exec(tk);
      if (!mt) continue;
      var closing = mt[1] === "/";
      var tag = mt[2].toLowerCase();
      var attrs = mt[3] || "";

      if (tag === "br") { out.push("\n"); continue; }
      if (tag === "script" || tag === "style") continue;

      if (tag === "b" || tag === "strong") {
        if (!closing) { var real = !isFakeBold(attrs); boldStack.push(real); if (real) { if (realBoldDepth === 0) out.push("**"); realBoldDepth++; } }
        else if (boldStack.length) { if (boldStack.pop()) { realBoldDepth--; if (realBoldDepth === 0) out.push("**"); } }
        continue;
      }
      if (tag === "i" || tag === "em") {
        if (!closing) { if (italicDepth === 0) out.push("*"); italicDepth++; }
        else if (italicDepth > 0) { italicDepth--; if (italicDepth === 0) out.push("*"); }
        continue;
      }

      if (tag === "u") {
        if (!closing) { if (underlineDepth === 0) out.push("__"); underlineDepth++; }
        else if (underlineDepth > 0) { underlineDepth--; if (underlineDepth === 0) out.push("__"); }
        continue;
      }
      if (tag === "ol" || tag === "ul") {
        if (!closing) {
          var tm = /\btype\s*=\s*["']?\s*([1aiI])/.exec(attrs);
          var im = /data-indent\s*=\s*["']?\s*(\d)/.exec(attrs);
          var lv = im ? Math.min(LIST_INDENT_MAX, parseInt(im[1], 10)) : 0;
          listStack.push({ type: (tm ? tm[1] : "a"), group: ++groupSeq, indent: lv });
        } else { listStack.pop(); pushNewline(); }
        continue;
      }
      if (tag === "li") {
        if (!closing) {
          var ctx = listStack[listStack.length - 1] || { type: "a", group: (groupSeq || (groupSeq = 1)) };
          pushNewline();
          out.push("[[LI:" + ctx.type + ":" + ctx.group + (ctx.indent ? ":" + ctx.indent : "") + "]]");
        } else pushNewline();
        continue;
      }

      if (BLOCK[tag]) { pushNewline(); if (!closing) { var hl = /\bdata-h3\b/.test(attrs) ? "[[H3]]" : /\bdata-h2\b/.test(attrs) ? "[[H2]]" : ""; if (hl) out.push(hl); } }

    }

    var s = out.join("");
    s = s.replace(/[ \t]+\n/g, "\n");
    s = s.replace(/^\n+/, "").replace(/\s+$/, "");
    return s;
  }

  function _esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function mdInlineToHtml(str) {
    var s = String(str == null ? "" : str);
    var out = [];
    var stack = [];
    var i = 0, buf = "";
    var flush = function () { if (buf) { out.push(_esc(buf)); buf = ""; } };

    var tagsFor = function (ch, n) {
      if (ch === "_") return ["<u>", "</u>"];
      if (n >= 3) return ["<b><i>", "</i></b>"];
      return n >= 2 ? ["<b>", "</b>"] : ["<i>", "</i>"];
    };
    while (i < s.length) {
      var c = s[i];
      if (c !== "*" && c !== "_") { buf += c; i++; continue; }
      var j = i; while (j < s.length && s[j] === c) j++;
      var run = j - i;

      if (c === "_" && run < 2) { buf += s.slice(i, j); i = j; continue; }
      var prev = i > 0 ? s[i - 1] : "";
      var next = j < s.length ? s[j] : "";

      var canClose = !!prev && !/\s/.test(prev);
      var canOpen = !!next && !/\s/.test(next);
      flush();
      var left = run;
      if (canClose) {
        while (left > 0 && stack.length) {
          var top = stack[stack.length - 1];
          if (top.ch !== c || left < top.n) break;
          var tags = tagsFor(c, top.n);
          out.splice(top.at, 0, tags[0]);
          out.push(tags[1]);
          left -= top.n;
          stack.pop();
        }
      }
      if (left > 0 && canOpen) stack.push({ ch: c, n: left, at: out.length });

      i = j;
    }
    flush();

    stack.length = 0;
    return out.join("");
  }
  var TAB_SPAN = '<span class="ed-tab" style="white-space:pre">	</span>';

  function textToHtml(val) {
    var lines = String(val == null ? "" : val).replace(/\r/g, "").split("\n");
    var html = "", i = 0;
    while (i < lines.length) {
      var m = /^\[\[LI:(1|a|i|I):(\d+)(?::(\d))?\]\]([\s\S]*)$/.exec(lines[i]);
      if (m) {
        var t = m[1], g = m[2], lv = Math.min(LIST_INDENT_MAX, parseInt(m[3] || "0", 10)), items = [];
        while (i < lines.length) {
          var mm = /^\[\[LI:(1|a|i|I):(\d+)(?::(\d))?\]\]([\s\S]*)$/.exec(lines[i]);
          if (!mm || mm[1] !== t || mm[2] !== g) break;
          items.push(mm[4]); i++;
        }
        html += '<ol type="' + t + '"' + (lv ? ' data-indent="' + lv + '"' : "") + '>' + items.map(function (it) { return "<li>" + mdInlineToHtml(it) + "</li>"; }).join("") + "</ol>";
      } else {
        var line = lines[i]; i++;
        var hm = /^\[\[H([23])\]\] ?([\s\S]*)$/.exec(line);
        if (hm) { html += '<div data-h' + hm[1] + '="1">' + (hm[2] === "" ? "<br>" : mdInlineToHtml(hm[2]).replace(/\t/g, TAB_SPAN)) + "</div>"; continue; }

        html += line === "" ? "<div><br></div>" : "<div>" + mdInlineToHtml(line).replace(/	/g, TAB_SPAN) + "</div>";
      }
    }
    return html || "<div><br></div>";
  }

  function renderMarkersInHtml(html, citeMode) {
    var src = String(html == null ? "" : html);
    if (typeof document === "undefined" || !document.createElement) return src;
    if (!/[*_]/.test(src)) return src;
    var emphTag = citeMode === "nj" ? "u" : "i";
    var box = document.createElement("div");
    box.innerHTML = src;
    var walker = document.createTreeWalker(box, 4 , null);
    var pending = [], n;
    while ((n = walker.nextNode())) {
      if (!/[*_]/.test(n.nodeValue)) continue;
      var rendered = mdInlineToHtml(n.nodeValue).replace(/<(\/?)(?:b|i|u)>/g, function (_m, close) {
        return "<" + close + emphTag + ">";
      }).replace(new RegExp("<" + emphTag + "><" + emphTag + ">", "g"), "<" + emphTag + ">")
        .replace(new RegExp("</" + emphTag + "></" + emphTag + ">", "g"), "</" + emphTag + ">");

      if (rendered !== _esc(n.nodeValue)) pending.push([n, rendered]);
    }
    for (var i = 0; i < pending.length; i++) {
      var node = pending[i][0], holder = document.createElement("span");
      holder.innerHTML = pending[i][1];
      var frag = document.createDocumentFragment();
      while (holder.firstChild) frag.appendChild(holder.firstChild);
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    }
    return box.innerHTML;
  }

  function looksLikeHtml(s) {
    return /<\/?(p|div|br|span|b|strong|i|em|ol|ul|li|h[1-6]|a|font|blockquote|pre|table|tr|td|th)\b[^>]*>/i.test(String(s == null ? "" : s));
  }

  function toText(value) {
    var v = String(value == null ? "" : value);
    return looksLikeHtml(v) ? htmlToText(v) : v;
  }

  function keepCaretFromEnd(root, fn) {
    var after = -1;
    try {
      var sel = typeof window !== "undefined" && window.getSelection ? window.getSelection() : null;
      if (root && sel && sel.rangeCount && sel.isCollapsed && root.contains(sel.anchorNode)) {
        var r = document.createRange();
        r.selectNodeContents(root);
        r.setStart(sel.anchorNode, sel.anchorOffset);
        after = r.toString().length;
      }
    } catch (_) { after = -1; }
    try { fn(); } finally {
      if (after >= 0) {
        try {
          var nodes = [], w = document.createTreeWalker(root, 4, null), n;
          while ((n = w.nextNode())) nodes.push(n);
          var left = after, at = null, off = 0;

          for (var i = nodes.length - 1; i >= 0; i--) {
            var len = nodes[i].nodeValue.length;
            if (left < len) { at = nodes[i]; off = len - left; break; }
            left -= len;
          }
          var rr = document.createRange();
          if (at) rr.setStart(at, off); else rr.setStart(root, 0);
          rr.collapse(true);
          var s2 = window.getSelection(); s2.removeAllRanges(); s2.addRange(rr);
        } catch (_) {}
      }
    }
  }

  var API = { htmlToText: htmlToText, textToHtml: textToHtml, looksLikeHtml: looksLikeHtml, toText: toText, renderMarkersInHtml: renderMarkersInHtml, keepCaretFromEnd: keepCaretFromEnd };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (typeof window !== "undefined") window.EditorText = API;
})();
