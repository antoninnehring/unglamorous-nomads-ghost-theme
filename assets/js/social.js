// Social bar (partials/social-bar.hbs): a reaction (applause) and a copy-link, as one split pill.
// Pressing either ripples a halftone wave out of the button (the site's print, not a sparkle)
// and rolls its count up.
//
// Counts: with a counter endpoint configured (window.UN_SOCIAL_API, GET ?key= → {react, copy};
// POST {key, kind} → same), everyone sees the same numbers. Without one, each visitor only sees
// their own presses (kept in localStorage), and a count stays hidden until it is at least 1.
import track from './track';

var MAX_REACTS = 10;                          // one visitor can clap a story up to 10 times

function store(key) {
  try { return JSON.parse(localStorage.getItem('sb:' + key)) || { react: 0, copy: 0, mine: 0 }; }
  catch (e) { return { react: 0, copy: 0, mine: 0 }; }
}
function save(key, v) { try { localStorage.setItem('sb:' + key, JSON.stringify(v)); } catch (e) {} }

// count roll: the old number slides up and out, the new one rises in
function setCount(el, n, animate) {
  var txt = n > 0 ? String(n) : '';
  var prev = el.dataset.value || '';
  if (prev === txt) return;
  el.dataset.value = txt;
  if (!animate || !prev) { el.textContent = txt; return; }
  // the old number comes from the stored value, never from the element's text: during a roll the
  // element holds both spans, and a quick second press read "37"+"38" as "3738" (then 12 digits)
  var out = document.createElement('span'); out.className = 'sb-roll sb-roll-out'; out.textContent = prev;
  var inn = document.createElement('span'); inn.className = 'sb-roll sb-roll-in'; inn.textContent = txt;
  el.textContent = ''; el.appendChild(out); el.appendChild(inn);
  setTimeout(function() { if (el.dataset.value === txt) el.textContent = txt; }, 420);
}

// halftone wave: a lattice of dots inside the button lights up in a ring spreading from the press
function wave(btn, x, y) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var r = btn.getBoundingClientRect();
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var cv = document.createElement('canvas');
  cv.className = 'sb-wave';
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  btn.appendChild(cv);
  var ctx = cv.getContext('2d');
  var color = getComputedStyle(btn).getPropertyValue('--sb-wave').trim() || '#E46B3E';
  var ox = (x - r.left) * dpr, oy = (y - r.top) * dpr;
  var step = 3 * dpr, maxD = Math.hypot(Math.max(ox, cv.width - ox), Math.max(oy, cv.height - oy));
  var t0 = performance.now(), DUR = 800, BAND = 9 * dpr;
  ctx.fillStyle = color;
  (function frame(now) {
    var p = Math.min(1, (now - t0) / DUR);
    var front = maxD * (1 - Math.pow(1 - p, 3));
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (var yy = step / 2; yy < cv.height; yy += step) {
      for (var xx = step / 2 + ((yy / step) % 2 ? step / 2 : 0); xx < cv.width; xx += step) {
        var d = Math.abs(Math.hypot(xx - ox, yy - oy) - front);
        if (d > BAND) continue;
        var k = (1 - d / BAND) * (1 - p);
        ctx.globalAlpha = k;
        ctx.beginPath(); ctx.arc(xx, yy, (0.5 + k) * dpr, 0, 6.283); ctx.fill();
      }
    }
    if (p < 1) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}

function api(method, key, kind) {
  var base = window.UN_SOCIAL_API;
  if (!base) return Promise.reject();
  var opts = method === 'POST'
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key, kind: kind }) }
    : {};
  return fetch(base + (method === 'GET' ? '?key=' + encodeURIComponent(key) : ''), opts).then(function(r) { return r.json(); });
}

export default function socialBar() {
  document.querySelectorAll('.sb').forEach(function(bar) {
    var key = bar.dataset.key, title = bar.dataset.title;
    var url = new URL(bar.dataset.url || location.href, location.href).href;   // always a full address
    var react = bar.querySelector('.sb-react'), copy = bar.querySelector('.sb-copy');
    var cReact = bar.querySelector('[data-count="react"]'), cCopy = bar.querySelector('[data-count="copy"]');
    var toast = bar.querySelector('.sb-toast');
    var mine = store(key);
    var shown = { react: mine.react, copy: mine.copy };
    setCount(cReact, shown.react); setCount(cCopy, shown.copy);
    if (mine.mine) react.classList.add('is-mine');
    api('GET', key).then(function(v) {
      shown = { react: v.react || 0, copy: v.copy || 0 };
      setCount(cReact, shown.react, true); setCount(cCopy, shown.copy, true);
    }).catch(function() {});

    react.addEventListener('click', function(e) {
      wave(react, e.clientX || react.getBoundingClientRect().left + 14, e.clientY || react.getBoundingClientRect().top + 14);
      if (mine.mine >= MAX_REACTS) return;
      mine.mine++; mine.react++; save(key, mine);
      track('clap', { content_type: key.split('-')[0], item_id: location.pathname });
      react.classList.add('is-mine');
      shown.react++; setCount(cReact, shown.react, true);
      api('POST', key, 'react').catch(function() {});
    });

    copy.addEventListener('click', function(e) {
      wave(copy, e.clientX || copy.getBoundingClientRect().left + 14, e.clientY || copy.getBoundingClientRect().top + 14);
      var native = !!(navigator.share && (window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent)));
      var counted = function() {
        mine.copy++; save(key, mine);
        shown.copy++; setCount(cCopy, shown.copy, true);
        api('POST', key, 'copy').catch(function() {});
        // which stories get passed around, and how
        track('share', { method: native ? 'share_sheet' : 'copy_link', content_type: key.split('-')[0], item_id: new URL(url, location.href).pathname });
      };
      // phones: the share sheet (stories, WhatsApp, statuses); elsewhere: copy the link
      if (native) {
        navigator.share({ title: title, url: url }).then(counted).catch(function() {});
        return;
      }
      var done = function() {
        copy.classList.add('is-done');
        if (toast) { toast.textContent = 'Lien copié'; toast.classList.add('is-on'); }
        clearTimeout(copy._t);
        copy._t = setTimeout(function() { copy.classList.remove('is-done'); if (toast) toast.classList.remove('is-on'); }, 1600);
        counted();
      };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done).catch(function() { window.prompt('Le lien :', url); });
      else window.prompt('Le lien :', url);
    });
  });
}

// The clap/share rail hangs in the margin of the text. It must not start level with the chapo —
// that paragraph reaches past the column on both sides and the rail would sit against it — so it
// begins just below it. Measured rather than guessed: the chapo's height depends on the wording.
function railStart() {
  var rail = document.querySelector('.sb-rail');
  var article = rail && rail.closest('.gh-article');
  var chapo = article && article.querySelector('.gh-content.gh-canvas > p:first-child');
  if (!rail || !article || !chapo) return;
  function place() {
    // from where the story starts: the author row above the chapo, else the chapo itself
    var start = article.querySelector('.gh-article-info') || chapo;
    var box = rail.offsetParent || article;         // the rail is placed inside the story block (#lire)
    var top = start.getBoundingClientRect().top - box.getBoundingClientRect().top;
    rail.style.setProperty('--sb-rail-start', Math.round(top) + 'px');
  }
  place();
  window.addEventListener('resize', place);
  window.addEventListener('herolayout', place);
  window.addEventListener('load', place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
}
railStart();

// End-of-story share card (partials/share-card.hbs): the postcard and its button send the story the way the bar's
// link button does — same share sheet on phones, same copy elsewhere, same counts — by pressing that button.
function shareCard() {
  var card = document.querySelector('[data-share-card]');
  var copy = document.querySelector('.gh-sharing .sb-copy');
  if (!card || !copy) return;
  var btn = card.querySelector('.shc-btn');
  var native = !!(navigator.share && (window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent)));
  var go = function(e) {
    var r = btn.getBoundingClientRect();
    wave(btn, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
    copy.click();
    if (native) return;
    btn.classList.add('is-done');
    clearTimeout(btn._t);
    btn._t = setTimeout(function() { btn.classList.remove('is-done'); }, 1600);
  };
  btn.addEventListener('click', go);
  card.querySelector('.shc-postcard').addEventListener('click', go);
}
shareCard();

// End-of-story nudge (the designer, 18/10/2026): when the reader reaches the end of a story they haven't clapped, the
// clap glows in halftone dots — one strong pulse first, then a gentle one that keeps breathing until the clap.
// No words. Whichever clap is on screen: the rail in the margin on big screens, the row under the text elsewhere.
// Paused while the clap is off screen; without motion, a still halo.
function clapNudge() {
  var end = document.querySelector('.gh-sharing');
  if (!end) return;
  // reached or passed (a quick flick jumps past the end between two frames: an observer would miss it)
  var check = function() {
    if (end.getBoundingClientRect().top > window.innerHeight * 0.8) return;
    window.removeEventListener('scroll', check);
    start();
  };
  window.addEventListener('scroll', check, { passive: true });
  check();
  function start() {
    var bars = [document.querySelector('.gh-sharing .sb'), document.querySelector('.sb-rail .sb')];
    var bar = bars.filter(function(b) { return b && b.offsetParent !== null; })[0];
    if (!bar) return;
    var react = bar.querySelector('.sb-react');
    if (!react.classList.contains('is-mine')) glow(bar, react);   // not on a story already clapped
  }
}

function glow(bar, react) {
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var PAD = 40;                                                  // how far the dots reach past the pill
  var br = bar.getBoundingClientRect(), rr = react.getBoundingClientRect();
  var W = br.width + PAD * 2, H = br.height + PAD * 2;
  var cv = document.createElement('canvas');
  cv.className = 'sb-glow';
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  cv.style.left = -PAD + 'px'; cv.style.top = -PAD + 'px';
  bar.appendChild(cv);
  var ctx = cv.getContext('2d');
  ctx.fillStyle = getComputedStyle(bar).getPropertyValue('--sb-wave').trim() || '#E46B3E';
  var cx = (rr.left - br.left + rr.width / 2 + PAD) * dpr, cy = (rr.top - br.top + rr.height / 2 + PAD) * dpr;
  var pill = { x0: PAD * dpr, y0: PAD * dpr, x1: (PAD + br.width) * dpr, y1: (PAD + br.height) * dpr };
  var step = 5 * dpr, reach = Math.min(cx, cv.width - cx, cy, cv.height - cy);   // a round glow, gone before any edge
  var FIRST = 1400, BREATH = 2600;                               // the strong first pulse, then a slow breath
  var t0 = performance.now(), visible = true, stopped = false;
  function paint(t) {
    var first = t < FIRST, p = first ? t / FIRST : ((t - FIRST) % BREATH) / BREATH;
    var amp = first ? 1 : 0.32;                                  // ring strength: strong once, then gentle
    var front = reach * (first ? 1 - Math.pow(1 - p, 2) : p);
    var breathe = still ? 0.5 : 0.5 + 0.5 * Math.sin((t - FIRST) / BREATH * 6.283);  // the halo swells and settles
    var halo0 = first ? 0.55 * p : 0.4 + 0.18 * breathe;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (var y = step / 2; y < cv.height; y += step) {
      for (var x = step / 2 + ((y / step | 0) % 2 ? step / 2 : 0); x < cv.width; x += step) {
        if (x > pill.x0 - 2 && x < pill.x1 + 2 && y > pill.y0 - 2 && y < pill.y1 + 2) continue;   // around the pill, never on it
        var d = Math.hypot(x - cx, y - cy);
        if (d > reach) continue;
        var halo = (1 - d / reach) * halo0;
        var ring = still ? 0 : Math.max(0, 1 - Math.abs(d - front) / ((first ? 14 : 11) * dpr)) * (1 - p) * amp;
        var k = Math.min(1, halo + ring);
        if (k < 0.05) continue;
        ctx.globalAlpha = 0.3 + 0.65 * k;
        ctx.beginPath(); ctx.arc(x, y, (0.45 + (first ? 1.8 : 1.35) * k) * dpr, 0, 6.283); ctx.fill();
      }
    }
  }
  function frame(now) {
    if (stopped) return;
    if (visible) paint(now - t0);
    requestAnimationFrame(frame);
  }
  if (still) paint(FIRST + BREATH / 4);
  else { requestAnimationFrame(frame); react.classList.add('sb-pop'); setTimeout(function() { react.classList.remove('sb-pop'); }, 900); }   // the clap swells once with the first pulse
  // no drawing while the clap is off screen
  new IntersectionObserver(function(e) { visible = e[0].isIntersecting; }).observe(bar);
  react.addEventListener('click', function() {
    stopped = true; cv.classList.add('is-off'); setTimeout(function() { cv.remove(); }, 400);
  }, { once: true });
}
clapNudge();
