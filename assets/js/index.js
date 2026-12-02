// JavaScript files are compiled and minified during the build process to the assets/built folder.

// Import CSS
import "../css/index.css";

// Import JS
import frenchSpacing from "./frenchSpacing";
import menuOpen from "./menuOpen";
import readlist from "./readlist";
import ereader from "./ereader";
import themeToggle from "./themeToggle";
import podcastExtraits from "./podcastExtraits";
import heroParallax from "./heroParallax";
import heroRotator from "./heroRotator";
import dither from "./dither";
import contribuer from "./contribuer";
import explorateur from "./explorateur";
import about from "./about";
import socialBar from "./social";
import popularity from "./popularity";
import ecouter from "./ecouter";
import episode from "./episode";
import bookChoice from "./bookChoice";
import lazyComments from "./lazyComments";
import heroTitle from "./heroTitle";
import bookParallax from "./bookParallax";
import quoteCite from "./quoteCite";
import readsCount from "./readsCount";
import readMarks from "./readMarks";
import pwa from "./pwa";
import welcome from "./welcome";
import signupTracking from "./signupTracking";
import actionTracking from "./actionTracking";
import landing from "./landing";
import shelfParallax from "./shelfParallax";
import anchors from "./anchors";
import error404 from "./error404";
import search from "./search";
import delights from "./delights";
import signupReturn from "./signupReturn";
import follow from "./follow";

// Call modules
frenchSpacing();      // first: every script after it measures the final text
menuOpen();
search();            // our own search (Ghost's sodo-search is excluded in default.hbs)
delights();          // random brève, Tuesday postmark, « Histoire terminée » stamp
signupReturn();      // a new touriste goes straight back to their story, with a welcome card
follow();            // « Suivre <auteur> »: an email at each of their stories
readlist();
ereader();
themeToggle();
podcastExtraits();
heroTitle();          // before dither(): the fade is placed from the final hero layout
dither();
heroParallax();
bookParallax();
shelfParallax();
quoteCite();
readMarks();         // before readsCount: it counts what this marks
readsCount();
pwa();
welcome();
signupTracking();
actionTracking();
landing();
heroRotator();
contribuer();
explorateur();
about();
socialBar();
popularity();
ecouter();
episode();
bookChoice();
lazyComments();
error404();         // 404: parallax + bubbles
anchors();          // in-post links to headings: encoded / broken ids, landing under the header

// author bio: Ghost keeps trailing blank lines, which pre-line would show as a gap
document.querySelectorAll('.ap-bio').forEach(function(b) { b.textContent = b.textContent.trim(); });

// Mark posts published within the last 7 days as "nouveau"
(function() {
  var now = Date.now();
  var week = 7 * 24 * 60 * 60 * 1000;
  document.querySelectorAll('.gh-card[data-published]').forEach(function(card) {
    var published = new Date(card.dataset.published).getTime();
    if (now - published < week) {
      var tag = card.querySelector('.gh-card-tag');
      if (tag) {
        var row = document.createElement('div');
        row.className = 'gh-card-tags-row';
        tag.parentNode.insertBefore(row, tag);
        row.appendChild(tag);
        var badge = document.createElement('span');
        badge.className = 'gh-card-new';
        badge.textContent = 'nouveau';
        row.appendChild(badge);
      }
    }
  });
})();

// Header: hides on scroll down, comes back on scroll up (transform only, nothing
// resizes); a hairline once scrolled; reading progress bar on posts
(function() {
  var header = document.querySelector('.gh-head');
  var progressBar = document.querySelector('.gh-progress-bar');
  var ticking = false;
  var lastY = 0;

  function update() {
    var scrollY = window.scrollY || window.pageYOffset;
    // going down, it leaves as it is (no paper bar appearing on its way out); the paper bar only comes
    // with it when it slides back in on the way up, and goes again at the very top
    var head = header.offsetHeight || 72;
    if (scrollY <= 10) { header.classList.remove('gh-head-hidden', 'gh-scrolled'); }
    else if (scrollY > lastY + 5) { if (scrollY > head) header.classList.add('gh-head-hidden'); }
    else if (scrollY < lastY - 5) { header.classList.add('gh-scrolled'); header.classList.remove('gh-head-hidden'); }
    lastY = scrollY;
    if (progressBar) {
      var docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) progressBar.style.width = (scrollY / docHeight * 100) + '%';
    }
    ticking = false;
  }
  window.addEventListener('scroll', function() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();

// Explorateur seals: each one stamped at its own angle, and roughly half of them
// pressed over the card's corner rather than inside it
document.querySelectorAll('.club-seal').forEach(function(el) {
  el.style.setProperty('--seal-tilt', (Math.random() * 68 - 34).toFixed(1) + 'deg');
  var out = Math.random() < 0.5;
  el.style.setProperty('--seal-x', (out ? -(8 + Math.random() * 8) : 10 + Math.random() * 6).toFixed(0) + 'px');
  el.style.setProperty('--seal-y', (out ? -(8 + Math.random() * 8) : 10 + Math.random() * 6).toFixed(0) + 'px');
});


// Every other stamp gets its own angle too, either way round — a sheet of them should never
// look like a grid. The CSS keeps its own angle as the default for the no-JS case.
document.querySelectorAll('.club-stamp, .cta-stamp').forEach(function(el) {
  el.style.setProperty('--stamp-tilt', (Math.random() * 40 - 20).toFixed(1) + 'deg');
});

// newsletter card and call-to-write card: never both on a page, one of them at random
// end of a brève: newsletter-cta (visitors, free members) and contributor-cta (explorateurs) never
// show together — the templates pick by reader, no more coin toss (the editor, 06/10/2026)

;// Books in 3D: three.js comes in its own file, fetched only when a book is on the page, the browser
// has WebGL, and motion is welcome. Until it's there (or without it), the flat cover shows.
(function() {
  if (!document.querySelector('[data-book3d]')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  // the flat covers stay hidden while the 3D loads, so the page doesn't show one book then swap it for
  // another at a different angle (the "jump"); after 4 s without 3D, the flat covers come back
  // three.js (134 KB) and the cover texture only when a book comes near the screen: the book card at the
  // end of every brève no longer weighs on the page's first load (performance pass, 17/10/2026)
  var started = false;
  function load() {
    if (started) return; started = true;
    var root = document.documentElement;
    root.classList.add('book3d-loading');
    setTimeout(function() { root.classList.remove('book3d-loading'); }, 4000);
    var cur = document.querySelector('script[src*="/assets/built/index.js"]');
    var s = document.createElement('script');
    s.src = cur ? cur.src.replace('/index.js', '/book3d.js') : '/assets/built/book3d.js';
    s.defer = true;
    document.head.appendChild(s);
  }
  if (!('IntersectionObserver' in window)) { load(); return; }
  var io = new IntersectionObserver(function(entries) {
    if (entries.some(function(e) { return e.isIntersecting; })) { io.disconnect(); load(); }
  }, { rootMargin: '800px 0px' });
  document.querySelectorAll('[data-book3d]').forEach(function(el) { io.observe(el); });
})();
