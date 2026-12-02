// Author page (author.hbs): "Les plus lues" — a bento of the three most-read stories — then the
// list of all the stories. Views come from a companion tool outside this repo (Umami) as
// /content/images/og/popularity.json ({"/slug/": views}). Without views the bento stays hidden and
// the list shows everything, newest first.
var TOP = 3;

export default function popularity() {
  var section = document.querySelector('.ap-popular');
  var tpl = document.querySelector('template.ap-cards');
  if (!section || !tpl) return;
  fetch('/content/images/og/popularity.json', { cache: 'no-cache' })
    .then(function(r) { if (!r.ok) throw r; return r.json(); })
    .then(function(views) {
      var pathOf = function(href) { return new URL(href, location.href).pathname; };
      var cards = Array.prototype.slice.call(tpl.content.children).map(function(card, i) {
        var a = card.matches('a[href]') ? card : card.querySelector('a[href]');   // a brève card is itself the link
        var path = a ? pathOf(a.getAttribute('href')) : '';
        return { card: card, path: path, v: views[path] || 0, i: i };
      });
      var top = cards.filter(function(c) { return c.v > 0; })
        .sort(function(a, b) { return b.v - a.v || a.i - b.i; })
        .slice(0, TOP);
      if (!top.length) return;
      var grid = section.querySelector('.ap-bento');
      var picked = {};
      top.forEach(function(c) { grid.appendChild(c.card.cloneNode(true)); picked[c.path] = true; });
      section.hidden = false;
      document.dispatchEvent(new CustomEvent('content:added', { detail: grid }));   // print layers, image sizes
    })
    .catch(function() {});
}
