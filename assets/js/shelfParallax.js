// Home, Livres tile: the two books are still images of the 3D render (content/images/covers/<slug>-3d.png,
// made once from book3d.js at rest) instead of a live three.js scene. They drift with the scroll, the
// front one faster than the one behind (data-shelf-speed), all the same way. Off with reduced motion.
export default function shelfParallax() {
  var books = [].slice.call(document.querySelectorAll('[data-shelf-speed]'));
  if (!books.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    books.forEach(function(el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -300 || r.top > vh + 300) return;
      var off = (r.top + r.height / 2 - vh / 2) - (el.__py || 0);   // from the middle of the screen, minus our own shift
      el.__py = Math.round(off * parseFloat(el.getAttribute('data-shelf-speed')));
      el.style.setProperty('--py', el.__py + 'px');
    });
  }
  update();
  window.addEventListener('scroll', function() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
}
