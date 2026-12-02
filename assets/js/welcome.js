// Welcome pages (custom-bienvenue*.hbs): today's date on the boarding pass stamp and, when Stripe's
// webhook hasn't reached Ghost yet, on the membership card; and the three brèves to start with —
// the most read of the list Ghost rendered (a companion tool outside this repo → popularity.json), else the latest.
var KEEP = 3;

function dates() {
  var now = new Date();
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  document.querySelectorAll('[data-today]').forEach(function(el) {
    el.textContent = pad(now.getDate()) + '.' + pad(now.getMonth() + 1) + '.' + String(now.getFullYear()).slice(2);
  });
  document.querySelectorAll('[data-today-if-empty]').forEach(function(el) {
    if (!el.textContent.trim()) el.textContent = now.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  });
}

export default function welcome() {
  dates();
  var grid = document.querySelector('[data-welcome-picks]');
  if (!grid) return;
  var cards = Array.prototype.slice.call(grid.children);
  var keep = function(list) { cards.forEach(function(c) { if (list.indexOf(c) === -1) c.remove(); }); list.forEach(function(c) { grid.appendChild(c); }); grid.classList.add('is-ready'); };
  fetch('/content/images/og/popularity.json', { cache: 'no-cache' })
    .then(function(r) { if (!r.ok) throw r; return r.json(); })
    .then(function(views) {
      var ranked = cards.map(function(c, i) { return { c: c, v: views[new URL(c.href, location.href).pathname] || 0, i: i }; })
        .sort(function(a, b) { return b.v - a.v || a.i - b.i; });
      keep(ranked.slice(0, KEEP).map(function(x) { return x.c; }));
    })
    .catch(function() { keep(cards.slice(0, KEEP)); });
}
