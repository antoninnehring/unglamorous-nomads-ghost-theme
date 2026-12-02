// In-post links to a heading (a guide's table of contents). Display only: the posts are not touched.
// Ghost stores heading ids percent-encoded as text (id="phase-n%E0%A5%A61-…"), the editor sometimes
// pastes a broken link (href="#id=&quot;phase-3-…&quot;"), and the browser's own jump lands the heading
// under the fixed header. So: resolve the target by id raw, decoded, or by the heading's own words,
// scroll it to just under the header, and if it sits behind the paywall, go to the paywall (the designer, 17/10/2026).
function key(s) {
  try { s = decodeURIComponent(s); } catch (e) {}
  return s.replace(/^#/, '').replace(/^id=["“]?|["”]$/g, '').replace(/&quot;/g, '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9०-९]+/g, '-').replace(/^-+|-+$/g, '');
}

function find(hash) {
  var raw = hash.replace(/^#/, '');
  if (!raw || raw.charAt(0) === '/') return null;                 // Portal links (#/portal/…)
  var el = document.getElementById(raw);
  if (!el) { try { el = document.getElementById(decodeURIComponent(raw)); } catch (e) {} }
  if (el) return el;
  var k = key(raw);
  if (!k) return null;
  var hs = document.querySelectorAll('.gh-content :is(h1, h2, h3, h4, h5, h6)');
  for (var i = 0; i < hs.length; i++) {
    if ((hs[i].id && key(hs[i].id) === k) || key(hs[i].textContent) === k) return hs[i];
  }
  return null;
}

function go(el, smooth) {
  var head = document.querySelector('#gh-head');
  var off = (head ? head.getBoundingClientRect().height : 0) + 16;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: smooth ? 'smooth' : 'instant' });
  // photos load as the page flies past and push the heading down: check again once it has settled
  var tries = 0;
  (function fix() {
    setTimeout(function() {
      var d = el.getBoundingClientRect().top - off;
      if (Math.abs(d) > 4) window.scrollTo({ top: window.scrollY + d, behavior: 'instant' });
      if (++tries < 4) fix();
    }, tries ? 400 : 900);
  })();
}

export default function anchors() {
  var content = document.querySelector('.gh-content');
  if (!content) return;
  document.addEventListener('click', function(e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var href = a.getAttribute('href');
    if (href === '#' || href.charAt(1) === '/') return;
    var el = find(href) || (a.closest('.gh-content') ? document.querySelector('.pw') : null);
    if (!el) return;
    e.preventDefault();
    if (el.id) history.pushState(null, '', '#' + el.id);
    go(el, true);
  });
  // arriving with a #heading in the URL: the browser's jump left it under the header (or found nothing)
  if (location.hash && location.hash.charAt(1) !== '/') {
    var settle = function() { var el = find(location.hash); if (el) go(el, false); };
    if (document.readyState === 'complete') settle(); else window.addEventListener('load', settle, { once: true });
  }
}
