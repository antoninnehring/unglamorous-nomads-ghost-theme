// Homepage hero parallax: each layer lags the page by (1 - speed) × scroll.
// Speeds come from the --speed-* variables on .hp-hero. Transforms are written
// straight onto each layer (translate3d) so a scroll frame never restyles the
// whole hero — only the four layers move, on the GPU.

export default function heroParallax() {
  var hero = document.querySelector('.hp-hero');
  if (!hero) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // modern browsers: the CSS scroll-driven animation in homepage.css does it on the compositor
  if (window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()')) return;

  var cs = getComputedStyle(hero);
  var speed = function(name) { return parseFloat(cs.getPropertyValue('--speed-' + name)) || 1; };
  var layers = [
    { el: hero.querySelector('.hp-hero-back'),  lag: 1 - speed('back'),  extra: '' },
    { el: hero.querySelector('.hp-hero-head'),  lag: 1 - speed('head'),  extra: '' },
    { el: hero.querySelector('.hp-hero-mid'),   lag: 1 - speed('mid'),   extra: '' },
    { el: hero.querySelector('.hp-hero-front'), lag: 1 - speed('front'), extra: ' scale(1.25)' },
    { el: hero.querySelector('.hp-hero-ctas'),  lag: 1 - speed('ctas'),  extra: '' }   // buttons lag a little too (desktop)
  ].filter(function(l) { return l.el; });

  var height = hero.offsetHeight;
  var top = hero.offsetTop;   // cached: reading it per frame forces a layout
  var lastY = -1;
  var ticking = false;

  // Phones: no per-layer parallax — the whole hero just lags the page a little, for depth
  var phone = window.matchMedia('(max-width: 740px)');
  var art = hero.querySelector('.hp-hero-art');
  var PHONE_LAG = 0.3;
  var mode = null;

  function update() {
    ticking = false;
    var m = phone.matches ? 'phone' : 'desk';
    if (m !== mode) {                                   // crossing the breakpoint: clear the other mode's transforms
      mode = m; lastY = -1;
      if (art) art.style.transform = '';
      layers.forEach(function(l) { l.el.style.transform = ''; });
    }
    if (mode === 'phone') {
      var py = Math.min(Math.max(window.scrollY - top, 0), height);
      if (py === lastY) return;
      lastY = py;
      if (art) art.style.transform = 'translate3d(0,' + Math.round(py * PHONE_LAG) + 'px,0)';
      return;
    }
    var y = Math.min(Math.max(window.scrollY - top, 0), height);
    if (y === lastY) return;
    lastY = y;
    layers.forEach(function(l) {
      l.el.style.transform = 'translate3d(0,' + Math.round(y * l.lag) + 'px,0)' + l.extra;
    });
  }
  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function() { height = hero.offsetHeight; top = hero.offsetTop; onScroll(); });
  update();
}
