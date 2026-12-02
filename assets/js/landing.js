// Campaign landing page (custom-embarquement.hbs): the motion around the form.
//  - the boat comes at the reader: a slow zoom from its bottom edge while the page scrolls;
//  - [data-parallax]: the floating brèves' photos, each at its own depth.
//  - the brèves' publication dates, as rubber date stamps.
// The motion is off with prefers-reduced-motion.

// all drift the same way, each at its own pace
var SPEEDS = [0.12, 0.22, 0.08, 0.28, 0.16, 0.3, 0.1, 0.2];

// Rubber date stamps on the brèves' cards: each character on its own band of the rubber, so none sits
// quite straight; the whole stamp pressed at an angle. Seeded by the date itself: the same every visit.
function dateStamps(root) {
  root.querySelectorAll('[data-datestamp]').forEach(function(el) {
    var text = el.textContent.trim().toUpperCase().replace('.', '');
    var seed = 0;
    for (var i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) % 9973;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 - 0.5; }   // -0.5 → 0.5
    el.innerHTML = '<span class="lp-datestamp-in">' + text.split(' ').map(function(band) {
      return '<span class="lp-band" style="--dy:' + (rnd() * 3).toFixed(1) + 'px;--r:' + (rnd() * 5).toFixed(1) + 'deg">' +
        band.split('').map(function(c) {
          var off = Math.abs(rnd()) > 0.25;   // about one letter in three slipped on the rubber
          return '<span style="--cy:' + (rnd() * (off ? 10 : 1.4)).toFixed(1) + 'px;--cr:' + (off ? rnd() * 14 : 0).toFixed(1) + 'deg">' + c + '</span>';
        }).join('') +
        '</span>';
    }).join('') + '</span>';
    el.style.setProperty('--tilt', (rnd() * 16).toFixed(1) + 'deg');
    el.style.setProperty('--ink', (0.78 + rnd() * 0.3).toFixed(2));
  });
}


// The quotes: shuffled, one shown at a time, the next fading in every 7 seconds (all of them stacked in one
// place, so the page never jumps). With reduced motion: one, picked at random, and it stays.
function quotes(root, calm) {
  var box = root.querySelector('[data-quotes]');
  if (!box) return;
  var all = [].slice.call(box.querySelectorAll('.lp-quote'));
  if (!all.length) { box.hidden = true; return; }
  for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = all[i]; all[i] = all[j]; all[j] = t; }
  var n = 0;
  all[0].classList.add('is-on');
  if (calm || all.length < 2) return;
  setInterval(function() {
    if (document.hidden) return;
    all[n].classList.remove('is-on');
    n = (n + 1) % all.length;
    all[n].classList.add('is-on');
  }, +box.getAttribute("data-every") || 7000);
}

export default function landing() {
  var root = document.querySelector('[data-landing]');
  if (!root) return;
  dateStamps(root);
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  quotes(root, calm);
  if (calm) return;
  var boat = root.querySelector('.lp-boat img');
  var floats = [].slice.call(root.querySelectorAll('[data-parallax]'));
  floats.forEach(function(el, i) { el.__s = parseFloat(el.getAttribute('data-parallax')) || SPEEDS[i % SPEEDS.length]; });   // data-parallax="0.1" sets its own pace
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    if (boat) boat.style.transform = 'scale(' + (1 + Math.min(1, window.scrollY / vh) * 0.12).toFixed(3) + ')';
    floats.forEach(function(el) {
      var r = el.getBoundingClientRect();
      var off = (r.top + r.height / 2 - vh / 2) - (el.__py || 0);   // distance from the middle of the screen, minus our own shift
      el.__py = Math.round(off * el.__s);
      el.style.setProperty('--py', el.__py + 'px');
    });
  }
  update();
  window.addEventListener('scroll', function() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
}

// a signup from a campaign page: the welcome page then gives the campaign story (#campagne) instead of the
// standing gift (custom-bienvenue.hbs). In this browser only.
document.querySelectorAll('.lp-form[data-members-form]').forEach(function(f) {
  f.addEventListener('submit', function() { try { localStorage.setItem('unglam-campaign', String(Date.now())); } catch (e) {} });
});
