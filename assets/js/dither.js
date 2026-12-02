// The print look around the photos. The photos themselves are printed in their files on upload
// (a companion tool outside this repo); what is drawn here are the halftone edges — hero, nav, footer, cards, club
// band, paywall — plus the one-ink photo layers and the photo sizes each slot needs.

// any CSS colour (incl. color-mix) → [r, g, b], via the browser's own resolver
var colorProbe;
function cssColor(v) {
  v = (v || '').trim();
  if (!v) return null;
  if (!colorProbe) { colorProbe = document.createElement('span'); colorProbe.style.display = 'none'; document.body.appendChild(colorProbe); }
  colorProbe.style.color = '';
  colorProbe.style.color = v;
  var m = getComputedStyle(colorProbe).color.match(/[\d.]+/g);
  if (!m || !colorProbe.style.color) return null;
  if (/^color\(srgb/.test(getComputedStyle(colorProbe).color)) return m.slice(0, 3).map(function(n) { return Math.round(+n * 255); });
  return m.slice(0, 3).map(Number);
}

function hex(h) {
  h = String(h).replace('#', '');
  return [0, 2, 4].map(function(i) { return parseInt(h.substr(i, 2), 16) || 0; });
}

// Tileable value noise, shared by every edge (ragged ink)
var NOISE_N = 128, NOISE = (function() {
  var a = new Float32Array(NOISE_N * NOISE_N);
  for (var i = 0; i < a.length; i++) a[i] = Math.random();
  return a;
})();
function noise(x, y) { return NOISE[((y & (NOISE_N - 1)) * NOISE_N) + (x & (NOISE_N - 1))]; }
function smoothNoise(x, y) {  // blurred noise for blotchy ink spread
  var x0 = Math.floor(x / 4), y0 = Math.floor(y / 4), fx = (x / 4) - x0, fy = (y / 4) - y0;
  var a = noise(x0, y0), b = noise(x0 + 1, y0), c = noise(x0, y0 + 1), d = noise(x0 + 1, y0 + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Scheduling. Every edge below is drawn pixel by pixel on the main thread (a few tens of ms each on
// a phone). Drawn together at load they made one long task that held up taps; now each canvas gets
// its own task, and the ones below the fold wait until they come near the screen.
function soon(fn) { setTimeout(fn, 0); }
function afterLoad(fn) {
  if (document.readyState === 'complete') soon(fn); else window.addEventListener('load', function() { soon(fn); }, { once: true });
}
var nearIO = null, nearFns = new Map();
function whenNear(el, fn) {
  if (!('IntersectionObserver' in window)) { soon(fn); return; }
  if (!nearIO) nearIO = new IntersectionObserver(function(entries) {
    entries.forEach(function(e) {
      if (!e.isIntersecting || !nearFns.has(e.target)) return;
      var f = nearFns.get(e.target);
      nearFns.delete(e.target); nearIO.unobserve(e.target);
      soon(f);                                     // one task per canvas, even when several arrive together
    });
  }, { rootMargin: '600px 0px' });
  nearFns.set(el, fn); nearIO.observe(el);
}
// a canvas below the fold: first drawn after load, once near the screen; redraws (width, theme) only
// once it has been drawn
function lazyCanvas(el, draw) {
  var drawn = false;
  afterLoad(function() { whenNear(el, function() { drawn = true; draw(); }); });
  return function redraw() { if (drawn) draw(); };
}

// Hero → next section: a halftone knockout in the page colour, pinned to the
// hero's bottom edge (so the parallax can't slide it away): round dots on a 45°
// screen, tiny at the top, growing until they merge — the print gives way to the page.
function heroDissolve() {
  var hero = document.querySelector('.hp-hero');
  if (!hero) return;
  var cv = document.createElement('canvas');
  cv.className = 'dz-dissolve';
  cv.setAttribute('aria-hidden', 'true');
  hero.insertBefore(cv, hero.querySelector('.hp-hero-ctas'));

  function draw() {
    var r = cv.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    cv.width = w; cv.height = h;
    var bg = hex(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim() || '#F5F0EB');
    // halftone knockout: page-coloured dots on a 45° screen grow until they merge
    var cell = 9 * dpr, cos = Math.SQRT1_2, sin = Math.SQRT1_2;
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cy = (cu * sin + cvv * cos) * cell;               // dot centre's height sets its size
        var t = Math.min(1, Math.max(0, cy / h));
        t = t * t * (3 - 2 * t);
        if (t <= 0.01) continue;
        var rad = cell * 0.78 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;   // ragged ink edge
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  soon(draw);
  var t;
  var lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(draw, 200);
  });
  new MutationObserver(function() { setTimeout(draw, 350); })   // after the theme colour transition
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// The nav's paper, everywhere: paper-coloured halftone, solid behind the links,
// dots shrinking away by the bar's bottom edge.
function headDissolve() {
  var head = document.querySelector('.gh-head');
  if (!head) return;
  var cv = document.createElement('canvas');
  cv.className = 'gh-head-dots';
  cv.setAttribute('aria-hidden', 'true');
  head.insertBefore(cv, head.firstChild);

  function draw() {
    var r = cv.getBoundingClientRect();
    var dpr = 2;                                  // always 2x: never scaled up
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    cv.width = w; cv.height = h;
    var bg = hex(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim() || '#F5F0EB');
    var cell = 3 * dpr, cos = Math.SQRT1_2, sin = Math.SQRT1_2;
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cy = (cu * sin + cvv * cos) * cell;
        var t = 1 - Math.min(1, Math.max(0, (cy - h * 0.72) / (h * 0.28)));  // solid behind the links, dots only on the bottom strip, gone at the edge
        t = t * t * (3 - 2 * t);
        if (t <= 0.01) continue;
        var rad = cell * 0.78 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  soon(draw);
  var t;
  var lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(draw, 200);
  });
  new MutationObserver(function() { setTimeout(draw, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Page → footer: the same halftone, flipped. Dots in the colour of whatever sits just
// above the footer (page, or the orange contributor band) start big at the footer's top
// edge and shrink away into the footer's own, darker paper.
function footerDissolve() {
  var foot = document.querySelector('.gh-foot');
  if (!foot) return;
  var cv = document.createElement('canvas');
  cv.className = 'dz-dissolve-foot';
  cv.setAttribute('aria-hidden', 'true');
  foot.insertBefore(cv, foot.firstChild);

  // the widest painted box whose bottom edge sits on the footer's top (the deepest one wins a tie).
  // Only boxes ending there can contain one that does, so the walk follows those down from the
  // footer's siblings instead of measuring every element of the page.
  function colourAbove() {
    var top = foot.getBoundingClientRect().top, best = null, bestW = 0;
    var level = Array.prototype.filter.call(foot.parentElement.children, function(el) { return el !== foot; });
    for (var depth = 0; level.length && depth < 40; depth++) {
      var next = [];
      level.forEach(function(el) {
        var r = el.getBoundingClientRect();
        if (Math.abs(r.bottom - top) > 2) return;
        next.push.apply(next, el.children);
        if (r.width < bestW) return;
        var bg = getComputedStyle(el).backgroundColor;
        if (!bg || bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg)) return;
        best = bg; bestW = r.width;
      });
      level = next;
    }
    return cssColor(best) || hex(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim() || '#F5F0EB');
  }

  // "over" mode (home): the section above slides under the footer's top band, so instead of the
  // page's colour dissolving into the footer, the footer's colour grows over whatever is there.
  var over = document.body.classList.contains('home-template');
  function draw() {
    var r = cv.getBoundingClientRect();
    var dpr = 2;                                  // always 2x, like the club band: never scaled up
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    var bg = over ? (cssColor(getComputedStyle(foot).getPropertyValue('--theme-bg2')) || hex(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg2').trim()))
                  : colourAbove();
    var cell = 5 * dpr, cos = Math.SQRT1_2, sin = Math.SQRT1_2;
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cy = (cu * sin + cvv * cos) * cell;
        var t = Math.min(1, Math.max(0, cy / h));
        if (!over) t = 1 - t;                                     // flipped: full at the top edge (over: full at the bottom)
        t = t * t * (3 - 2 * t);
        if (t <= 0.01) continue;
        var rad = cell * 0.78 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  // draw once the page has laid out (fonts, images), then on width changes / theme flips
  var redraw = lazyCanvas(cv, draw);
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(redraw, 200);
  });
  new MutationObserver(function() { setTimeout(redraw, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Podcast card: a halftone corner in the page colour — dots grow toward the
// bottom-left until they merge, the card breaking up into the page.
function cornerHalftone() {
  var card = document.querySelector('.hp-podcast');
  if (!card) return;
  var cv = document.createElement('canvas');
  cv.className = 'dz-corner';
  cv.setAttribute('aria-hidden', 'true');
  card.insertBefore(cv, card.firstChild);

  function draw() {
    var r = cv.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    var bg = hex(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim() || '#F5F0EB');
    var cell = 8 * dpr, cos = Math.SQRT1_2, sin = Math.SQRT1_2;
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cx = (cu * cos - cvv * sin) * cell, cy = (cu * sin + cvv * cos) * cell;
        // distance of the dot centre from the bottom-left corner, 0 at the corner → 1 at the far edge
        var dx = cx / w, dy = (h - cy) / h;
        var t = 1 - Math.min(1, Math.sqrt(dx * dx + dy * dy) / 0.95);
        t = Math.pow(t, 0.8);
        if (t <= 0.02) continue;
        var rad = cell * 1.05 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);   // > half a diagonal: dots merge well before the corner
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  var redraw = lazyCanvas(cv, draw);
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(redraw, 200);
  });
  new MutationObserver(function() { setTimeout(redraw, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Author cards: the portrait breaks up into the card colour at the bottom —
// dots in the card's background colour grow downward until they merge.
function cardFades() {
  var list = document.querySelectorAll('.au-fade');
  if (!list.length) return;
  function drawOne(cv, idx) {
    var r = cv.getBoundingClientRect();
    if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    var card = cv.closest('.au-card');
    var bg = cssColor(getComputedStyle(card).backgroundColor) || [237, 229, 223];
    // each card gets its own screen angle and a slightly slanted fade line (stable per card)
    var rnd = function(k) { var x = Math.sin((idx + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    var ang = (rnd(1) * 90) * Math.PI / 180;                // any screen angle, 0°–90°
    var slant = (rnd(2) < 0.5 ? -1 : 1) * (0.08 + rnd(3) * 0.17);   // fade edge tilts ~3°–8°, either way
    var cell = 7 * dpr, cos = Math.cos(ang), sin = Math.sin(ang);
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cxx = (cu * cos - cvv * sin) * cell, cy = (cu * sin + cvv * cos) * cell;
        var t = Math.min(1, Math.max(0, (cy + (cxx / w - 0.5) * slant * h) / h));
        t = t * t * (3 - 2 * t);
        if (t <= 0.01) continue;
        var rad = cell * 0.85 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  var redraws = Array.prototype.map.call(list, function(cv, i) { return lazyCanvas(cv, function() { drawOne(cv, i); }); });
  function drawAll() { redraws.forEach(function(f) { f(); }); }
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(drawAll, 200);
  });
  new MutationObserver(function() { setTimeout(drawAll, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Club Explorateur band: an all-in halftone in the hat's orange — full-strength dots that
// grow toward the bottom-right corner until they merge into solid colour.
function xpDots() {
  var cv = document.querySelector('.xp-dots');
  if (!cv) return;
  function draw() {
    var r = cv.getBoundingClientRect();
    if (!r.width) return;
    var dpr = 2;                                  // always 2x: on a 1x screen (or a zoomed view) a 1x canvas scaled up and read as coarse
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    var ink = cssColor(getComputedStyle(document.documentElement).getPropertyValue('--color-hat')) || [255, 85, 0];
    var cell = 6 * dpr, cos = Math.cos(0.26), sin = Math.sin(0.26);
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cx = (cu * cos - cvv * sin) * cell, cy = (cu * sin + cvv * cos) * cell;
        var dx = (w - cx) / w, dy = (h - cy) / h;
        var t = 1 - Math.min(1, Math.sqrt(dx * dx + dy * dy) / 0.92);
        t = Math.pow(t, 1.1);
        if (t <= 0.02) continue;
        var rad = cell * 1.0 * Math.sqrt(t) * (0.92 + smoothNoise(x / dpr, y / dpr) * 0.16);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.25;
        var cov = rad - dist + 0.7;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  var redraw = lazyCanvas(cv, draw);
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(redraw, 200);
  });
}

// One-ink photos. The files are already colour prints (a companion tool outside this repo); the mono
// version is that same file seen through an SVG duotone (luminance → ink…paper), laid
// over it as a clone. Cheap: same decoded image, no pixel work in JS.
// Every page: mono by default, the colour print comes back on hover.
var INK_TARGETS = [
  { img: '.bc .ds-photocard-img', hover: '.bc' },
  { img: '.hp-breves-stack .ds-photocard-img', hover: '.hp-breves-stack' },
  { img: '.ds-photocard-img', hover: '.ds-photocard' },
  { img: '.gh-card-image', hover: '.gh-card' },
  { img: '.hp-thisweek-img', hover: '.hp-thisweek' },
  { img: '.lf-img', hover: '.lf-item, .lf-hero-print, .lf-media' },
  { img: '.ap-row-thumb img', hover: '.ap-row' }
];                                   // the article hero stays in colour

// Printed photos sit in <picture class="pp"> (AVIF source + JPEG img, partials/print-srcset-avif.hbs),
// which has no box of its own (display: contents): the photo's real container is the one above it.
function sourcesOf(img) {
  var p = img.parentElement;
  return p && p.tagName === 'PICTURE' ? Array.prototype.filter.call(p.children, function(c) { return c.tagName === 'SOURCE'; }) : [];
}
function boxOf(img) {
  var p = img.parentElement;
  return p && p.classList.contains('pp') ? p.parentElement : p;
}
// the one-ink twin follows its photo: an img, or (photo in a <picture>) a .pp picture holding one,
// placed after the photo's own .pp picture, so both sit side by side in the photo's container
function hostOf(img) {
  var p = img.parentElement;
  return p && p.classList.contains('pp') ? p : img;
}
function twinOf(img) {
  var n = hostOf(img).nextElementSibling;
  if (n && n.tagName === 'PICTURE') n = n.querySelector('img');
  return n && n.classList.contains('dz-ink') ? n : null;
}

var SVGNS = 'http://www.w3.org/2000/svg';
function inkLayers() {
  var home = document.body.classList.contains('home-template');
  var defs = null, filters = {}, n = 0;

  // a print is ink on paper in both themes: the light end is always the light paper (the dark page
  // colour would turn every photo into ink-on-near-black mud)
  var PAPER = [245, 240, 235];
  function paper() { return PAPER; }
  function table(fn, a, b) { fn.setAttribute('tableValues', (a / 255).toFixed(3) + ' ' + (b / 255).toFixed(3)); }
  function paint(f) {
    var p = paper(), k = f.__ink;
    table(f.__r, k[0], p[0]); table(f.__g, k[1], p[1]); table(f.__b, k[2], p[2]);
  }
  function filterFor(ink) {
    var key = ink.join(',');
    if (filters[key]) return filters[key].id;
    if (!defs) {
      var svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      defs = document.createElementNS(SVGNS, 'defs');
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }
    var f = document.createElementNS(SVGNS, 'filter');
    f.id = 'dz-ink-' + (n++);
    f.setAttribute('color-interpolation-filters', 'sRGB');
    var m = document.createElementNS(SVGNS, 'feColorMatrix');
    m.setAttribute('type', 'matrix');
    m.setAttribute('values', '.2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  0 0 0 1 0');
    var ct = document.createElementNS(SVGNS, 'feComponentTransfer');
    ['R', 'G', 'B'].forEach(function(c) {
      var fn = document.createElementNS(SVGNS, 'feFunc' + c);
      fn.setAttribute('type', 'table');
      ct.appendChild(fn);
      f['__' + c.toLowerCase()] = fn;
    });
    f.appendChild(m); f.appendChild(ct);
    f.__ink = ink;
    paint(f);
    defs.appendChild(f);
    filters[key] = f;
    return f.id;
  }

  INK_TARGETS.forEach(function(t) {
    document.querySelectorAll(t.img).forEach(function(img) {
      if (img.closest('.no-print') || img.__inkSeen || img.classList.contains('dz-ink')) return;
      img.__inkSeen = true;
      var box = boxOf(img);
      var cs = getComputedStyle(box);
      if (cs.position === 'static') box.style.position = 'relative';
      var ink = cssColor(cs.getPropertyValue('--print-ink')) || hex(getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim() || '#2B070B');
      var clone = img.cloneNode(false);
      clone.removeAttribute('id');
      clone.alt = '';
      clone.setAttribute('aria-hidden', 'true');
      clone.classList.add('dz-ink');
      var ics = getComputedStyle(img);
      clone.style.objectFit = ics.objectFit;
      clone.style.objectPosition = ics.objectPosition;
      clone.style.filter = 'url(#' + filterFor(ink) + ')';
      var sources = sourcesOf(img);
      if (sources.length) {
        // the twin gets the same sources, so it picks the very file the photo picked (one download,
        // shared): an img alone would take the JPEG while the photo shows the AVIF
        var twinPic = document.createElement('picture');
        twinPic.className = 'pp';
        sources.forEach(function(src) { twinPic.appendChild(src.cloneNode(false)); });
        twinPic.appendChild(clone);
        hostOf(img).insertAdjacentElement('afterend', twinPic);
      } else {
        img.insertAdjacentElement('afterend', clone);
      }

      var invert = !home && t.subInvert;
      if (invert) box.classList.add('dz-invert');
      var hover = t.hover && img.closest(t.hover);
      if (hover) hover.classList.add(invert ? 'dz-hover-invert' : 'dz-hover');
    });
  });

}

// Same grain on screen for every photo, whatever was uploaded: every baked size file is really
// <w> px of print (a companion tool outside this repo), so the only thing left is making the browser load the
// file that matches the pixels actually shown. Every local photo offers the same fine ladder of
// baked sizes (at most 1.33x apart, so the grain varies by 25% at most), and its sizes is set to
// its real on-screen width: Ghost writes sizes="720px" into article images (ours show at up to
// 1180px or full-bleed), and tiles/cards crop with object-fit: cover, so a landscape photo in a
// square needs a wider file.
var LADDER = [300, 400, 500, 600, 800, 1000, 1200, 1600, 2000];   // the AVIF prints (printbake.py WIDTHS from 300) = theme image_sizes
var JPEG_LADDER = [300, 600, 1200];                                 // the JPEG fallback (printbake.py JPEG_WIDTHS): browsers without AVIF
// The print's version (printbake.py LOOK). Images are cached for a year, so a re-bake under the
// same URL would never reach returning readers: changing this makes every browser fetch the new files.
// One source: partials/print-v.hbs, printed on <html data-print-v> and in every photo's srcset (partials/print-srcset.hbs).
var PRINT_V = document.documentElement.getAttribute('data-print-v') || 'dfa9435a47';
var LOCAL_IMG = /^(?!.*\/covers\/)(.*\/content\/images\/)(?:size\/w\d+\/(?:format\/\w+\/)?)?((?!size\/|covers\/)[^?]+\.(?:jpe?g|png|webp))(\?.*)?$/i;

// One dot size on screen everywhere (the designer, 17/10/2026: it varied 1.3-5.7 CSS px from page to page).
// The dots are CELL = 6 px in every baked file (printbake.py), so a photo shown n CSS px wide gets the file
// nearest to n x 6 / DOT px: its dots land at DOT CSS px whatever the screen's density. The article hero has its own print for the same dot (printbake.py › HERO_W).
var DOT = 2.8, PER_CSS = 6 / DOT;   // 2.25 until 17/10 noon; the designer: « too thin », grain 25% bigger (printbake.py › DOT_CSS follows)
var DPR_CAP = Math.min(1, 2 / (window.devicePixelRatio || 1));   // depth plates (Essais/Guides) only: drawn at most at 2x
function fileFor(n) {
  var need = n * PER_CSS;
  return LADDER.reduce(function(a, w) { return Math.abs(Math.log(w / need)) < Math.abs(Math.log(a / need)) ? w : a; }, LADDER[0]);
}

// A size Ghost hasn't generated yet 404s when its URL carries a query (?v=…): Ghost only resizes on
// the fly for the bare URL. Baked prints always exist, but an image print-bake hasn't reached (a new
// upload, a PNG) would stay broken — so a failed ?v= image is retried once without it.
function unbakedRescue() {
  var bare = function(v) { return v.split('?v=' + PRINT_V).join('').replace(/&big=1/g, ''); };
  function rescue(img) {
    if (img.tagName !== 'IMG') return;
    if (img.__rescued) {                               // the bare AVIF failed too (a slow server can fail its first
      if (img.__plain) return;                         // AVIF): drop the AVIF sources, the img's own JPEG takes over
      img.__plain = true;
      sourcesOf(img).forEach(function(src) { src.remove(); });
      if (img.srcset) img.srcset = img.srcset;         // nudge the browser to pick again
      return;
    }
    var cur = img.getAttribute('srcset') || img.getAttribute('src') || '';
    if (cur.indexOf('?v=' + PRINT_V) === -1) return;
    img.__rescued = true;
    sourcesOf(img).forEach(function(src) { if (src.srcset) src.srcset = bare(src.srcset); });   // a picture keeps choosing its source
    if (img.srcset) img.srcset = bare(img.srcset);
    if (img.getAttribute('src')) img.src = bare(img.getAttribute('src'));
  }
  window.addEventListener('error', function(e) { if (e.target && e.target.tagName === 'IMG') rescue(e.target); }, true);
  document.querySelectorAll('img').forEach(function(img) { if (img.complete && !img.naturalWidth && (img.srcset || img.getAttribute('src'))) rescue(img); });
}

// Photos below the fold (templates mark them data-lazy-print, with data-srcset / data-src instead of
// srcset / src): nothing loads until a photo comes within ~800px of the screen, then exactly the
// baked size it needs. The browser's own loading="lazy" fetched them all at once on slow phones.
var printIO = null;
function lazyPrints() {
  // A cropped card (object-fit: cover) needs the photo's shape to know how wide it really shows: a portrait
  // in a tall card wants a third of the file a landscape does. The baked 30px JPEG (~1 KB) tells it first.
  function activate(img) {
    var cover = getComputedStyle(img).objectFit === 'cover';
    var any = (img.dataset.srcset || img.dataset.src || '').split(/[ ,]/)[0];
    var probe = cover && !img.dataset.ar && any.replace(/size\/w\d+\/(format\/\w+\/)?/, 'size/w30/');
    if (!probe || probe === any) return place(img);
    var t = new Image();
    t.onload = function() { if (t.naturalHeight) img.dataset.ar = t.naturalWidth / t.naturalHeight; place(img); };
    t.onerror = function() { place(img); };
    t.src = probe;
  }
  function place(img) {
    [img, twinOf(img)].forEach(function(el) {                    // the photo and its one-ink twin
      if (!el || el.tagName !== 'IMG' || !el.hasAttribute('data-lazy-print')) return;
      var r = el.getBoundingClientRect();
      var w = r.width || (boxOf(el) && boxOf(el).getBoundingClientRect().width) || 0;
      if (r.height && getComputedStyle(el).objectFit === 'cover') w = Math.max(w, r.height * (+img.dataset.ar || 1.5));   // the crop enlarges it
      // sizes = the chosen file's width in CSS px: the browser then takes exactly that file
      var sizes = w ? Math.floor(fileFor(w) / (window.devicePixelRatio || 1)) + 'px' : null;
      // the AVIF source first: the img picks among its picture's sources the moment its own srcset lands
      sourcesOf(el).forEach(function(src) {
        if (sizes) src.sizes = sizes;
        if (src.dataset.srcset) { src.srcset = src.dataset.srcset; src.removeAttribute('data-srcset'); }
      });
      if (sizes) el.sizes = sizes;
      if (el.dataset.srcset) el.srcset = el.dataset.srcset;
      if (el.dataset.src) el.src = el.dataset.src;
      el.removeAttribute('data-lazy-print');
    });
  }
  var imgs = document.querySelectorAll('img[data-lazy-print]:not(.dz-ink)');
  if (!('IntersectionObserver' in window)) { imgs.forEach(activate); return; }
  if (!printIO) printIO = new IntersectionObserver(function(entries) {
    entries.forEach(function(e) { if (e.isIntersecting) { printIO.unobserve(e.target); activate(e.target); } });
  }, { rootMargin: '1600px 0px' });   // two screens ahead: the cards are there before they scroll in
  imgs.forEach(function(img) { printIO.observe(img); });
}

function fitSizes() {
  var imgs = [];
  function needed(img) {
    var r = img.getBoundingClientRect();
    if (!r.width) return 0;
    var w = r.width;
    if (img.naturalWidth && r.height && getComputedStyle(img).objectFit === 'cover') {
      w = Math.max(w, r.height * img.naturalWidth / img.naturalHeight);   // the crop enlarges it
    }
    return Math.ceil(w);
  }
  function bestSizes(img) {
    var n = needed(img);
    if (!n) return null;
    var dpr = window.devicePixelRatio || 1;
    var best = fileFor(n);
    return { best: best, val: Math.floor(best / dpr) + 'px' };
  }
  function apply(img) {
    var n = needed(img);
    if (!n) return;
    // The print's dots are a fixed size in the file (printbake.py CELL), so the texture on screen is
    // only right when the file is about as wide as the photo's device pixels. The browser takes the
    // next size UP (a 660px photo at 2x = 1320 device px got the 1600 file: dots 17% too fine), so
    // steer it to the NEAREST baked size instead: sizes = that file's width in CSS px.
    var dpr = window.devicePixelRatio || 1;
    var best = fileFor(n);
    var picked = /\/size\/w(\d+)\//.exec(img.currentSrc || '');               // the file the browser chose (loading or loaded)
    if (picked && +picked[1] === best) return;
    var val = Math.floor(best / dpr) + 'px';
    if (img.sizes === val) return;
    img.sizes = val;
    sourcesOf(img).forEach(function(src) { src.sizes = val; });
    var twin = twinOf(img);                                               // the one-ink layer follows
    if (twin) {
      sourcesOf(twin).forEach(function(src) { src.sizes = val; });
      twin.sizes = val;
    }
  }
  document.querySelectorAll('img').forEach(function(img) {
    if (img.classList.contains('dz-ink') || img.__fit) return;
    img.__fit = true;
    // the article hero is a background under the title and the dot fade: the size the page asked for
    // (100vw) is plenty — fitting it to its tall cover crop pulled a 2400px file (≈1.8 MB) on phones
    // Same for the author page's cover, a full-bleed background: fitting its crop after the browser had
    // picked a file made phones download it twice (w800, then w1000)
    if (img.closest('.gh-post-hero-image') || img.classList.contains('ap-cover-img')) return;
    // the landing's floating photos: small, decorative, their sizes set in the template (a 160px photo was pulled at 1200)
    // and its boat, a drawing not a photo: rewriting it as a print loaded the pirogue twice (w1200, then w2000)
    if (img.closest('.lp-float, .lp-boat, .share-card, .lp-gift')) return;   // + the end-of-story share card: a finished picture, not a photo
    var m = (img.getAttribute('src') || '').match(LOCAL_IMG);
    if (!m || !(img.srcset || img.closest('.gh-content') || img.classList.contains('ab-img'))) return;   // theme photos + article images + À propos
    // Chrome reuses any bigger candidate of the same srcset already in memory: the same photo shown
    // full-width (author page with no cover) would make its small copy load the 2000 file and print
    // too fine. Big displays get URLs of their own, so small copies choose on their own.
    // Templates already print the ladder (partials/print-srcset.hbs): keep it, only fit the sizes below —
    // rewriting it would make the browser download every photo a second time.
    var printed = img.srcset.indexOf('?v=' + PRINT_V) !== -1;
    var q = '?v=' + PRINT_V + (img.getBoundingClientRect().width >= 900 ? '&big=1' : '');
    if (!printed) {
      // article images (Ghost's cards, old HTML posts): the AVIF ladder in a <picture class="pp">, the
      // few JPEG sizes as the img's own fallback — the same pair the templates print
      var avif = LADDER.map(function(w) { return m[1] + 'size/w' + w + '/format/avif/' + m[2] + q + ' ' + w + 'w'; }).join(', ');
      var pic = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
      if (!pic) {
        pic = document.createElement('picture');
        pic.className = 'pp';
        img.parentNode.insertBefore(pic, img);
        pic.appendChild(img);
      }
      Array.prototype.forEach.call(pic.querySelectorAll(':scope > source'), function(src) { src.remove(); });   // Ghost's own (webp…) are not baked
      // the right size BEFORE the source lands: once the browser has a bigger file it never steps down
      var bs = bestSizes(img);
      if (bs) img.sizes = bs.val;
      var source = document.createElement('source');
      source.type = 'image/avif';
      source.srcset = avif;
      if (img.sizes) source.sizes = img.sizes;
      pic.insertBefore(source, img);
      img.srcset = JPEG_LADDER.map(function(w) { return m[1] + 'size/w' + w + '/' + m[2] + q + ' ' + w + 'w'; }).join(', ');
    }
    imgs.push(img);
    apply(img);
    if (!img.complete) img.addEventListener('load', function() { apply(img); }, { once: true });
  });
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(function() { imgs.forEach(apply); }, 250);
  });
}

// Paywall (partials/content-cta.hbs): the free preview dissolves into the band — dots in the
// band's colour, tiny at the top, merging into solid band at the bottom.
function paywallDissolve() {
  var cv = document.querySelector('.pw-fade');
  var band = document.querySelector('.pw-band');
  if (!cv || !band) return;
  function draw() {
    // never taller than the free preview: a short preview must not fade over the hero and its author row
    var content = document.querySelector('.gh-content');
    if (content) {
      var room = band.getBoundingClientRect().top - content.getBoundingClientRect().top;
      cv.style.height = Math.max(0, Math.min(260, room)) + 'px';
    }
    var r = cv.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    cv.width = w; cv.height = h;
    var col = cssColor(getComputedStyle(band).backgroundColor) || [43, 7, 11];
    var cell = 9 * dpr, cos = Math.SQRT1_2, sin = Math.SQRT1_2;
    var img = new ImageData(w, h), d = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
        var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
        var cy = (cu * sin + cvv * cos) * cell;
        var t = Math.min(1, Math.max(0, cy / h)); t = t * t * (3 - 2 * t);
        if (t <= 0.01) continue;
        var rad = cell * 0.78 * Math.sqrt(t) * (0.9 + smoothNoise(x / dpr, y / dpr) * 0.2);
        var du = (u - cu) * cell, dv = (v - cvv) * cell;
        var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.3;
        var cov = rad - dist + 0.7;
        if (y >= h - 1) cov = 1;
        if (cov <= 0) continue;
        var i = (y * w + x) * 4;
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
      }
    }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  var redraw = lazyCanvas(cv, draw);
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth; clearTimeout(t); t = setTimeout(redraw, 200);
  });
  new MutationObserver(function() { setTimeout(redraw, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Article hero → page: a long, fine halftone instead of the smooth gradient. Page-coloured
// dots on a small grid, tiny at the top of the fade, merging into solid page at the bottom.
// Drawn once with canvas circles (no per-pixel work), redrawn only on width/theme change.
function postHeroDots() {
  var box = document.querySelector('.gh-post-hero-image');
  var overlay = box && box.querySelector('.gh-post-hero-overlay');
  if (!overlay) return;
  var cv = document.createElement('canvas');
  cv.className = 'gh-post-hero-dots';
  cv.setAttribute('aria-hidden', 'true');
  overlay.appendChild(cv);
  var FROM = 0.22, TO = 0.9;                 // same span as the old gradient
  function draw() {
    var r = box.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (!w || !h) return;
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--theme-bg').trim() || '#F5F0EB';
    // solid page by the time the text starts (on phones the photo runs far below the hero)
    // the photo stays clear behind the hero text; the dots run from under the author line to where
    // the article text starts, so white hero text is never on paper and body text never on the photo
    // a long, progressive fade: tiny dots from about 40% down the hero, growing slowly until they
    // merge into the page a little past the start of the text (whose first lines sit on dense dots)
    // the photo stays clear behind the title; from under the author line the dots grow slowly
    // over a long stretch and only merge into the page well into the text
    // long and progressive: from just under the author line (the title block sits mid-hero, clear
    // photo behind it) down to solid page just before the story starts
    // the author row now sits on the paper under the fade: the dots start under the title block
    // and merge into the page just above that row (or at the audio player's middle, below)
    var content = document.querySelector('.gh-article-info') || document.querySelector('.gh-content');
    var heroBox = document.querySelector('.gh-post-hero-content');
    // measured at rest: the hero text slides up on load (heroContentReveal), and a draw made mid-slide
    // put the fade's start 50px lower, until the load event (Portal, embeds: seconds later) redrew it
    var slide = heroBox ? new DOMMatrixReadOnly(getComputedStyle(heroBox).transform === 'none' ? undefined : getComputedStyle(heroBox).transform).m42 : 0;
    var y0 = heroBox ? (heroBox.getBoundingClientRect().bottom - slide - r.top + 10) * dpr : h * FROM;
    var y1 = content ? (content.getBoundingClientRect().top - r.top - 36) * dpr : h * TO;   // clean paper above the author row
    // a brève read aloud: the player rides the seam, the dots merge into the page at its middle
    var vh = document.querySelector('.ecoute:not([hidden])');
    if (vh) { var vr = vh.getBoundingClientRect(); y1 = (vr.top + vr.height / 2 - r.top) * dpr; }
    y1 = Math.min(Math.max(y1, y0 + 200 * dpr), h - 2);
    box.style.setProperty('--hero-photo-h', Math.ceil(y1 / dpr + 8) + 'px');   // the photo stops under the solid paper
    // twice as long (asked 2026-09-30): same end, the dots start twice as far up (they run behind the title)
    y0 = Math.max(0, y1 - (y1 - y0) * 0.75);        // 2 → 0.75 (2026-10-06): the dots start below the title block, more of the photo
    ctx.fillRect(0, y1, w, h - y1);
    var cell = 4.5 * dpr, rmax = cell * 0.75;
    ctx.beginPath();
    for (var row = 0, y = y0; y < y1 + cell; row++, y = y0 + row * cell * 0.866) {
      var t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      t = t * t * (3 - 2 * t);
      var rad = rmax * Math.pow(t, 0.8);             // slow start: tiny dots for a long while
      if (rad < 0.35 * dpr) continue;
      for (var x = (row % 2) * cell / 2; x < w + cell; x += cell) {
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, 6.2832);
      }
    }
    ctx.fill();
    overlay.classList.add('has-dots');
  }
  draw();
  // the layout moves after the first draw (web fonts, the fitted title, the audio player):
  // redraw then, or the dots end up over the first lines of the story
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  window.addEventListener('load', draw);
  window.addEventListener('herolayout', draw);
  var t, lastW = window.innerWidth;
  window.addEventListener('resize', function() {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth; clearTimeout(t); t = setTimeout(draw, 200);
  });
  new MutationObserver(function() { setTimeout(draw, 350); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// Essais, Guides: depth. a companion tool outside this repo cuts each feature photo into three printed plates
// (content/images/depth/<photo>/{back,mid,fore}-{800,1600}.avif): the scene with its middle ground and
// subject filled in, the middle ground, the subject. Stacked in the frame, each moves at its own speed on
// the frame's scroll timeline (pages.css › lf-d-*), so the subject slides over a background that is
// really there. Each plate gets the photo's one-ink twin, so mono by default / colour on hover still holds.
// Only where scroll-driven CSS exists and motion is welcome; a photo without plates keeps its plain drift.
var DEPTH_V = '9105895c5f';          // = a companion tool outside this repo --look: new plates, new URLs
function depthLayers() {
  if (!(window.CSS && CSS.supports('animation-timeline: view()'))) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.lf-media').forEach(function(frame) {
    var img = frame.querySelector('img.lf-img:not(.dz-ink)');
    if (!img || frame.__depth) return;
    frame.__depth = true;
    var m = (img.getAttribute('src') || img.getAttribute('data-src') || '').match(LOCAL_IMG);
    if (!m) return;
    var base = m[1] + 'depth/' + m[2] + '/';
    var url = function(name, w) { return base + name + '-' + w + '.avif?v=' + DEPTH_V; };
    whenNear(frame, function() {
      var probe = new Image();                       // plates exist for this photo? (the smallest file)
      probe.onload = function() { build(frame, img, url); };
      probe.src = url('fore', 800);
    });
  });

  function build(frame, img, url) {
    var box = boxOf(img), twin = twinOf(img);
    var w = frame.getBoundingClientRect().width || box.getBoundingClientRect().width;
    var sizes = Math.ceil(w * 1.4 * DPR_CAP) + 'px';  // the plates are drawn 1.4x the frame (room to move)
    var stack = document.createElement('div');
    stack.className = 'lf-depth';
    stack.setAttribute('aria-hidden', 'true');
    var pending = 0;
    ['back', 'mid', 'fore'].forEach(function(name) {
      var layer = document.createElement('img');
      layer.className = 'lf-depth-' + name;
      layer.alt = '';
      layer.decoding = 'async';
      layer.sizes = sizes;
      layer.srcset = url(name, 800) + ' 800w, ' + url(name, 1600) + ' 1600w';
      pending++;
      layer.addEventListener('load', ready, { once: true });
      layer.addEventListener('error', function() { stack.remove(); }, { once: true });
      stack.appendChild(layer);
      if (twin) {                                    // its one-ink copy: same file, the photo's duotone filter
        var ink = layer.cloneNode(false);
        ink.classList.add('dz-ink');
        ink.style.filter = twin.style.filter;
        stack.appendChild(ink);
      }
    });
    box.appendChild(stack);
    function ready() {
      if (--pending) return;
      stack.classList.add('is-ready');
      frame.classList.add('has-depth');              // the flat photo steps aside (pages.css)
    }
  }
}

// Brève précédente / suivante: on hover a halftone in the ink rises from the card's outer bottom corner
// (left for the previous one, right for the next), dots growing until they merge (the designer, 17/10/2026).
// Drawn once per card; readmore.css fades it in on :hover.
function breveNavCorners() {
  var links = document.querySelectorAll('.bn-link');
  if (!links.length) return;
  links.forEach(function(link) {
    var cv = document.createElement('canvas');
    cv.className = 'bn-dots';
    cv.setAttribute('aria-hidden', 'true');
    link.insertBefore(cv, link.firstChild);
    var right = link.classList.contains('bn-next');
    function draw() {
      var r = cv.getBoundingClientRect();
      if (!r.width) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      // a palette tone lighter than the ink (the card's border colour): the title and label stay crisp on it
      var ink = cssColor(getComputedStyle(document.documentElement).getPropertyValue('--theme-border')) || [214, 205, 196];
      var reach = Math.min(w * 0.6, 280 * dpr);              // a wide, light patch (the designer: lighter, bigger): small dots only, so the text on it still reads
      var cell = 5 * dpr, cos = Math.cos(0.26), sin = Math.sin(0.26);
      var img = new ImageData(w, h), d = img.data;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var u = (x * cos + y * sin) / cell, v = (-x * sin + y * cos) / cell;
          var cu = Math.floor(u) + 0.5, cvv = Math.floor(v) + 0.5;
          var cx = (cu * cos - cvv * sin) * cell, cy = (cu * sin + cvv * cos) * cell;
          var dx = (right ? w - cx : cx) / reach, dy = (h - cy) / (h * 1.3);
          var t = 1 - Math.min(1, Math.sqrt(dx * dx + dy * dy));
          t = Math.pow(t, 0.9);
          if (t <= 0.02) continue;
          var rad = cell * 0.36 * Math.sqrt(t) * (0.92 + smoothNoise(x / dpr, y / dpr) * 0.16);   // never merge: at most a third of the cell
          var du = (u - cu) * cell, dv = (v - cvv) * cell;
          var dist = Math.sqrt(du * du + dv * dv) + (smoothNoise(x * 1.5, y * 1.5) - 0.5) * cell * 0.25;
          var cov = rad - dist + 0.7;
          if (cov <= 0) continue;
          var i = (y * w + x) * 4;
          d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; d[i + 3] = cov >= 1 ? 255 : cov * 255;
        }
      }
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cv.getContext('2d').putImageData(img, 0, 0);
    }
    var redraw = lazyCanvas(cv, draw);
    var t, lastW = window.innerWidth;
    window.addEventListener('resize', function() {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(t); t = setTimeout(redraw, 200);
    });
    new MutationObserver(function() { setTimeout(redraw, 350); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  });
}

export default function dither() {
  postHeroDots();
  // cards added after load (author page's most-read bento): same image sizes and print layers
  document.addEventListener('content:added', function() { fitSizes(); inkLayers(); lazyPrints(); });
  unbakedRescue();
  paywallDissolve();
  fitSizes();
  inkLayers();
  lazyPrints();
  depthLayers();
  heroDissolve();
  headDissolve();
  footerDissolve();
  cornerHalftone();
  cardFades();
  xpDots();
  breveNavCorners();
}
