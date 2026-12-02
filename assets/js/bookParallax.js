// Book push (end of a brève): the cover and the writer's portrait read as closer than the page.
// Foreground moves faster than what's behind it, so as the band crosses the screen both get an
// extra upward push on top of the scroll — the portrait more than the cover, so the two separate
// in depth. JS rather than a CSS scroll timeline: the timeline didn't progress in every engine.
export default function bookParallax() {
  var band = document.querySelector('.book-push');
  if (!band) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // amp: how far it travels over the passage (px) — more = closer. rot: degrees it turns over the
  // passage, on top of its resting tilt. Shadow < cover < portrait, back to front.
  // The shadow barely moves (14px over the whole passage), sitting 36px below and 28px right of the
  // book at rest. It is never allowed above the book: while the book is still low (entering), the
  // shadow is held at least 8px under it. It turns with the book so its corners never peek out.
  var layers = [
    { el: band.querySelector('.book-push-shadow'), amp: 14,  rot: -3, tilt: 0, dx: 10, dy: 36, under: 190 },   // fixed 10px to the right: it only ever moves vertically
    { el: band.querySelector('.book-push-img'),    amp: 190, rot: -3, tilt: 0, dx: 0,  dy: 0 },
    { el: band.querySelector('.book-push-author'), amp: 400, rot: -8, tilt: -7, dx: 0, dy: 0 }   // left of the book: tilted the other way
  ].filter(function(l) { return l.el; });
  if (!layers.length) return;

  var ticking = false;
  function frame() {
    ticking = false;
    var r = band.getBoundingClientRect();
    var vh = window.innerHeight;
    if (r.bottom < -200 || r.top > vh + 200) return;       // off screen: leave it
    // -1 when the band enters at the bottom, 0 centred, +1 when it leaves at the top
    var p = ((vh / 2) - (r.top + r.height / 2)) / ((vh + r.height) / 2);
    p = Math.max(-1, Math.min(1, p));
    layers.forEach(function(l) {
      var y = l.dy - p * l.amp, dx = l.dx;
      if (l.under) {
        y = Math.max(y, -p * l.under + 8);                     // never above the book (book amp = l.under)
        // the higher the book climbs off its shadow, the fainter and softer the shadow: crisp and full
        // on entry, gone by 70% of the passage, blurring as it goes (the one blurred shadow, asked for)
        var t = (p + 1) / 2;
        l.el.style.opacity = Math.max(0, 1 - t / 0.7).toFixed(3);
        l.el.style.filter = 'blur(' + (t * 22).toFixed(1) + 'px)';
      }
      l.el.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + (l.tilt + p * l.rot).toFixed(2) + 'deg)';
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
}
