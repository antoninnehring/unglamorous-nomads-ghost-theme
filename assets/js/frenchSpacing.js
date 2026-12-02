// French typography, applied to the rendered page (text only: never inside code, forms or scripts),
// so every text follows the house rules without anyone having to type them (the designer, 07/10/2026):
//   - quotes are French: "…" and “…” become « … », with a narrow no-break space inside;
//   - three dots become the ellipsis …;
//   - the space before ? ! : ; » and after « becomes a narrow no-break space (U+202F), so the mark never
//     ends up alone at the start of a line ("victime / ?").
// The posts themselves keep whatever was typed: nothing to fix in the editor, old or new.
var SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|CODE|PRE|NOSCRIPT|SVG|TEMPLATE)$/;
var NNBSP = ' ';
var BEFORE = /[  ]([?!:;»])/g;
var AFTER = /(«)[  ]/g;
var BLOCK = /^(P|LI|H[1-6]|BLOCKQUOTE|FIGCAPTION|TD|TH|DT|DD|DIV|SECTION|ARTICLE|ASIDE|HEADER|FOOTER|NAV|BUTTON|LABEL)$/;
var OPENS_AFTER = /[\s(\[{—–\-\/«'’]/;           // a straight " after these opens a quote

export default function frenchSpacing() {
    if (!document.body) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
            for (var p = n.parentNode; p && p !== document.body; p = p.parentNode) {
                if (SKIP.test(p.nodeName.toUpperCase()) || p.isContentEditable) return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    var prev = ' ', block = null;                           // the last character seen, across inline tags of one block
    function blockOf(n) {
        for (var p = n.parentNode; p && p !== document.body; p = p.parentNode) if (BLOCK.test(p.nodeName.toUpperCase())) return p;
        return document.body;
    }
    nodes.forEach(function (n) {
        var v = n.nodeValue;
        if (!v) return;
        var b = blockOf(n);
        if (b !== block) { block = b; prev = ' '; }        // a new paragraph: a quote at its start opens
        if (n.previousSibling && n.previousSibling.nodeName === 'BR') prev = ' ';   // old posts: <br> as a paragraph break
        if (/["“”]|\.\.\./.test(v)) {
            var out = '', eatSpace = false;
            for (var i = 0; i < v.length; i++) {
                var c = v[i];
                var before = out.length ? out[out.length - 1] : prev;
                var open = c === '“' || (c === '"' && (before === undefined || OPENS_AFTER.test(before)));
                var close = c === '”' || (c === '"' && !open);
                if (open) { out += '«' + NNBSP; eatSpace = true; continue; }
                if (close) { out = out.replace(/[   ]+$/, '') + NNBSP + '»'; eatSpace = false; continue; }
                if (eatSpace && (c === ' ' || c === ' ')) continue;
                eatSpace = false;
                out += c;
            }
            v = out.replace(/\.\.\.(?!\.)/g, '…');
        }
        if (/[  ][?!:;»]|«[  ]/.test(v)) v = v.replace(BEFORE, NNBSP + '$1').replace(AFTER, '$1' + NNBSP);
        if (v !== n.nodeValue) n.nodeValue = v;
        prev = v[v.length - 1] || prev;
    });
}
