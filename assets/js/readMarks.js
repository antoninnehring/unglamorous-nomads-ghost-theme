// "Lu ✓": which stories this reader has really read, in this browser (visitors and members alike).
//
// A story counts as read only when, in one visit, the reader both
//   - reached its end: the bottom of the screen got past 85% of the text, and
//   - spent real time on it: at least 45% of the time the text takes at 250 words a minute (so fast
//     readers, up to ~2x, still count; someone flicking through doesn't), and at least 15 seconds.
// Only active time counts: the tab in front, and someone scrolling, moving or typing in the last 30 s.
// Listening to most of a brève (ecouter.js) counts too.
//
// Then, on every page but the home: a small "Lu ✓" at the end of the story's meta line on its cards
// (brèves, essais, guides, bento, "Dans le même genre"), and a chip at the end of its row on the author
// page. The same record feeds readsCount.js ("Déjà 7 histoires lues").

var KEY = 'stories-read';
var WPM = 250, SHARE = 0.45, MIN_S = 15, MAX_S = 600, DEPTH = 0.85, IDLE_MS = 30000;
var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

export function readStories() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}

function slugOf(href) {
  try { return new URL(href, location.href).pathname.replace(/^\/|\/$/g, ''); } catch (e) { return ''; }
}

export function markRead(slug) {
  if (!slug) return;
  var read = readStories();
  if (read[slug]) return;
  read[slug] = Date.now();
  var keys = Object.keys(read);
  if (keys.length > 2000) delete read[keys.sort(function(a, b) { return read[a] - read[b]; })[0]];
  try { localStorage.setItem(KEY, JSON.stringify(read)); } catch (e) {}
  document.dispatchEvent(new CustomEvent('story:read', { detail: slug }));
}

// --- on a story: is it being read? ---
function watch() {
  if (!document.body.classList.contains('post-template')) return;
  var content = document.querySelector('.gh-article .gh-content');
  if (!content || document.querySelector('.pw')) return;                 // behind the paywall: not readable
  var slug = slugOf(location.href);
  if (!slug || /-podcast(-extrait)?$/.test(slug) || readStories()[slug]) return;

  var words = (content.innerText || '').split(/\s+/).filter(Boolean).length;
  var needed = Math.min(MAX_S, Math.max(MIN_S, words / WPM * 60 * SHARE));
  var active = 0, reachedEnd = false, last = Date.now(), done = false;

  function depth() {
    var r = content.getBoundingClientRect();
    if ((window.innerHeight - r.top) / Math.max(1, r.height) >= DEPTH) reachedEnd = true;
  }
  function poke() { last = Date.now(); }
  ['scroll', 'wheel', 'pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(function(ev) {
    window.addEventListener(ev, poke, { passive: true });
  });
  window.addEventListener('scroll', depth, { passive: true });
  depth();

  var timer = setInterval(function() {
    if (done) return;
    if (document.visibilityState === 'visible' && Date.now() - last < IDLE_MS) active++;
    if (reachedEnd && active >= needed) { done = true; clearInterval(timer); markRead(slug); }
  }, 1000);
}

// --- on the lists: show it ---
function badge(cls) {
  var s = document.createElement('span');
  s.className = cls;
  s.innerHTML = 'Lu ' + CHECK;
  s.setAttribute('aria-label', 'Déjà lu');
  return s;
}

function show() {
  if (document.body.classList.contains('home-template')) return;          // not on the home page
  var read = readStories();
  if (!Object.keys(read).length) return;
  var targets = [
    // [card, its link, where the mark goes]
    ['.bc', null, '.bc-meta'],
    ['.lf-item', '.lf-item-title a', '.lf-by'],
    ['.gh-card', '.gh-card-link', '.gh-card-meta > span'],
  ];
  targets.forEach(function(t) {
    document.querySelectorAll(t[0]).forEach(function(card) {
      if (card.__readMark) return;
      var link = t[1] ? card.querySelector(t[1]) : card;
      var where = card.querySelector(t[2]);
      if (!link || !where || !read[slugOf(link.getAttribute('href'))]) return;
      card.__readMark = true;
      card.classList.add('is-read');
      where.appendChild(document.createTextNode(' · '));
      where.appendChild(badge('read-mark'));
    });
  });
  document.querySelectorAll('.ap-row').forEach(function(row) {             // author page: a chip at the end
    var link = row.querySelector('.ap-row-link');
    if (row.__readMark || !link || !read[slugOf(link.getAttribute('href'))]) return;
    row.__readMark = true;
    row.classList.add('is-read');
    link.appendChild(badge('read-chip'));
  });
}

export default function readMarks() {
  watch();
  show();
  document.addEventListener('content:added', show);                        // cards added later (author bento)
}
