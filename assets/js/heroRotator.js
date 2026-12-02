// Homepage hero: "Des histoires …" ending, cycled with a light fade-and-slide —
// the old ending drifts up and fades out, the new one rises into place.
// One text swap per phrase; the motion is opacity/transform only (compositor),
// so it keeps running smoothly while the page scrolls.
// Order is fully random, reshuffled every cycle.

var OUT_MS = 260;    // must match the CSS transition on .hp-hero-live
var HOLD_MS = 1500;

function shuffle(list) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

export default function heroRotator() {
  var live = document.querySelector('.hp-hero-live');
  var phrases = Array.prototype.map.call(document.querySelectorAll('.hp-hero-phrase'), function(p) {
    return p.textContent.trim();
  });
  if (!live || phrases.length < 2) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Fully random order, reshuffled every full cycle, never the same phrase twice in a row
  var order = shuffle(phrases);
  var current = 0;
  live.textContent = order[0];

  // sleep while the hero is off screen
  var visible = true;
  var hero = live.closest('.hp-hero');
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function(e) { visible = e[0].isIntersecting; }).observe(hero);
  }

  function swap(text) {
    live.classList.add('is-out');                       // old ending drifts up and fades
    setTimeout(function() {
      live.textContent = text;
      live.classList.remove('is-out');
      live.classList.add('is-pre');                     // new ending starts just below, invisible
      void live.offsetWidth;                            // commit that start state
      live.classList.remove('is-pre');                  // …and rises into place
    }, OUT_MS);
  }

  function next() {
    if (!visible) { setTimeout(next, 500); return; }
    current++;
    if (current >= order.length) {
      var last = order[order.length - 1];
      order = shuffle(phrases);
      if (order[0] === last) order.push(order.shift());
      current = 0;
    }
    swap(order[current]);
    setTimeout(next, OUT_MS * 2 + HOLD_MS);
  }
  setTimeout(next, HOLD_MS);
}
