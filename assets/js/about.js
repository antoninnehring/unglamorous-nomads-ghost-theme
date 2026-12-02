// À propos: things reveal as they enter the screen, the manifesto lights up word by word
// with the scroll, and the road line fills as you go down the timeline.

// Essais / Guides: numbered in publishing order, so the newest text carries the highest number
function numberLongforms() {
  var list = document.querySelector('.lf-list[data-total]');
  if (!list) return;
  var total = +list.dataset.total, offset = ((+list.dataset.page || 1) - 1) * (+list.dataset.limit || 0);
  list.querySelectorAll('.lf-num[data-i]').forEach(function(n) {
    n.textContent = 'N° ' + (total - offset - (+n.dataset.i) + 1);
  });
}

export default function about() {
  numberLongforms();
  var root = document.querySelector('.ab');
  if (!root) return;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // manifesto: one span per word
  var big = root.querySelector('[data-words]');
  var words = [];
  if (big) {
    big.innerHTML = big.textContent.trim().split(/\s+/).map(function(w) { return '<span class="ab-w">' + w + '</span>'; }).join(' ');
    words = big.querySelectorAll('.ab-w');
  }

  if (calm || !('IntersectionObserver' in window)) {
    root.querySelectorAll('.ab-reveal').forEach(function(el) { el.classList.add('is-in'); });
    words.forEach(function(w) { w.classList.add('is-lit'); });
    return;
  }

  root.classList.add('ab-anim');
  var io = new IntersectionObserver(function(entries) {
    entries.forEach(function(e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
  root.querySelectorAll('.ab-reveal').forEach(function(el) { io.observe(el); });

  var fill = root.querySelector('.ab-road-fill');
  var road = root.querySelector('.ab-road');
  var ticking = false;
  // photo drift fallback for browsers without scroll-driven animations
  var drift = root.querySelectorAll('.ab-hero-photo, .ab-break');
  drift.forEach(function(f) { f.__dy = 0; });
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    drift.forEach(function(f) {
      var r = f.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var t = (r.top - f.__dy + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);   // -1 → 1 across the screen
      var y = Math.round(t * 60);                        // the whole frame lags the page by up to ±60px
      f.__dy = y;
      f.style.translate = '0 ' + y + 'px';
    });
    if (big) {
      var r = big.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      var n = Math.round(p * words.length);
      words.forEach(function(w, i) { w.classList.toggle('is-lit', i < n); });
    }
    if (fill && road) {
      var rr = road.getBoundingClientRect();
      var q = Math.min(1, Math.max(0, (vh * 0.6 - rr.top) / rr.height));
      fill.style.transform = 'scaleY(' + q.toFixed(3) + ')';
    }
  }
  window.addEventListener('scroll', function() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

