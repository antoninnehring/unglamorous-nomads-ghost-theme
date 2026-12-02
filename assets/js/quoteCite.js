// A quote typed as “…” — Author keeps its attribution inline in the post. Split the trailing
// "— Author" (or "- Author") off into its own element so the theme can set it apart from the quote.
export default function quoteCite() {
  document.querySelectorAll('.gh-content blockquote').forEach(function(q) {
    if (q.querySelector('.bq-cite')) return;
    // the theme hangs a large opening quote in the margin, so the typed “ ” around the words go
    stripMarks(q);
    // walk back from the end to the last text node that holds a dash
    var walker = document.createTreeWalker(q, NodeFilter.SHOW_TEXT);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    for (var i = nodes.length - 1; i >= 0; i--) {
      var t = nodes[i].nodeValue;
      var m = t.match(/\s[—–-]\s*([^—–]{2,80})\s*$/);
      if (!m) continue;
      var cite = document.createElement('span');
      cite.className = 'bq-cite';
      cite.textContent = '— ' + m[1].trim();
      nodes[i].nodeValue = t.slice(0, m.index).replace(/\s+$/, '');
      q.appendChild(cite);
      return;
    }
  });
}

function stripMarks(q) {
  var walker = document.createTreeWalker(q, NodeFilter.SHOW_TEXT), nodes = [], n;
  while ((n = walker.nextNode())) if (n.nodeValue.trim()) nodes.push(n);
  if (!nodes.length) return;
  var first = nodes[0], open = /^\s*[“"«]\s*/;
  if (!open.test(first.nodeValue)) return;              // no opening mark typed: leave it as written
  first.nodeValue = first.nodeValue.replace(open, '');
  for (var i = nodes.length - 1; i >= 0; i--) {         // the matching closing mark, before any attribution
    var v = nodes[i].nodeValue, k = Math.max(v.lastIndexOf('”'), v.lastIndexOf('"'), v.lastIndexOf('»'));
    if (k >= 0) { nodes[i].nodeValue = v.slice(0, k) + v.slice(k + 1).replace(/^\s+(?=[—–-])/, ' '); return; }
  }
}
