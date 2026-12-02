import track from './track';
// ── Reading List (per member: in this browser, and synced across devices when the service is there) ──
// Every change is kept in localStorage first, so the list always works offline and before the sync
// service exists. a companion tool outside this repo (notifications service) then merges the member's devices:
// additions and removals are timestamped, and a removal beats an older add, so a story taken off the
// list on the phone stays off on the laptop. Same merge rule on both sides (readlist-sync/readlist.js).

const SYNC_API = '/notifications/api/readlist';

function getMemberKey() {
  const uuid = document.body.dataset.member;
  return uuid ? `readlist-${uuid}` : null;
}

function readJson(key) {
  if (!key) return {};
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}
function writeJson(key, value) {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { console.warn('Liste de lecture : stockage plein', e); }   // QuotaExceededError
}

function getReadlist() { return readJson(getMemberKey()); }
function getRemoved() { return readJson(getMemberKey() && getMemberKey() + '-removed'); }
function saveReadlist(list) { writeJson(getMemberKey(), list); }
function saveRemoved(removed) { writeJson(getMemberKey() && getMemberKey() + '-removed', removed); }

function addToReadlist(post) {
  const list = getReadlist();
  list[post.slug] = {
    title: post.title,
    url: post.url,
    excerpt: post.excerpt,
    feature_image: post.feature_image,
    authors: post.authors,
    date: post.date,
    added_at: Date.now()
  };
  saveReadlist(list);
  pushSoon();
}

function removeFromReadlist(slug) {
  const list = getReadlist();
  delete list[slug];
  saveReadlist(list);
  const removed = getRemoved();
  removed[slug] = Date.now();
  saveRemoved(removed);
  pushSoon();
}

function isInReadlist(slug) {
  const list = getReadlist();
  return slug in list;
}

// ── Sync across devices ──
let syncOff = false;          // the service isn't there (or the member isn't signed in): browser-only list
let pushTimer = null;

function merge(a, b) {
  const items = Object.assign({}, a.items), removed = Object.assign({}, a.removed);
  for (const [slug, it] of Object.entries(b.items || {})) if (!items[slug] || it.added_at > items[slug].added_at) items[slug] = it;
  for (const [slug, ts] of Object.entries(b.removed || {})) if (!(removed[slug] >= ts)) removed[slug] = ts;
  for (const [slug, ts] of Object.entries(removed)) if (items[slug] && items[slug].added_at <= ts) delete items[slug];
  return { items, removed };
}

async function syncRequest(method, body) {
  const token = await fetch('/members/api/session', { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : ''));
  if (!token) return null;
  const r = await fetch(SYNC_API, {
    method,
    credentials: 'same-origin',
    headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  return r.ok ? r.json() : null;
}

function pushSoon() {
  if (syncOff || !getMemberKey()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    syncRequest('PUT', { items: getReadlist(), removed: getRemoved() }).catch(() => {});
  }, 800);
}

// pull the member's list from the other devices, merge it in, send back what this device adds
async function syncReadlist() {
  // off until the service is live (theme setting "readlist_sync", Design › Site-wide): no wasted requests
  if (!document.documentElement.hasAttribute('data-readlist-sync')) { syncOff = true; return false; }
  if (!getMemberKey()) return false;
  let remote;
  try { remote = await syncRequest('GET'); } catch (e) { remote = null; }
  if (!remote) { syncOff = true; return false; }
  const local = { items: getReadlist(), removed: getRemoved() };
  const merged = merge(remote, local);
  const before = JSON.stringify(local.items);
  saveReadlist(merged.items);
  saveRemoved(merged.removed);
  if (JSON.stringify(merged.items) !== JSON.stringify(remote.items) || JSON.stringify(merged.removed) !== JSON.stringify(remote.removed)) pushSoon();
  return JSON.stringify(merged.items) !== before;   // something came from another device
}

// ── Helpers for safe DOM creation ──
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else node.setAttribute(k, v);
    }
  }
  for (const child of children) {
    if (typeof child === 'string') node.appendChild(document.createTextNode(child));
    else if (child) node.appendChild(child);
  }
  return node;
}

function buildCard(slug, post, container) {
  const article = el('article', { class: 'gh-card readlist-card' });

  const link = el('a', { class: 'gh-card-link', href: post.url });

  if (post.feature_image) {
    const picture = el('picture', { class: 'gh-card-picture' });
    const img = el('img', {
      src: post.feature_image,
      alt: post.title,
      class: 'gh-card-image',
      loading: 'lazy'
    });
    picture.appendChild(img);
    link.appendChild(picture);
  }

  const content = el('div', { class: 'gh-card-content' });
  const inner = el('div', null);

  const meta = el('span', { class: 'gh-card-meta' });
  const metaInner = el('span', null,
    el('time', { class: 'smallcaps gh-date' }, post.date + ' — '),
    el('span', { class: 'smallcaps' }, 'par ' + (post.authors || ''))
  );
  meta.appendChild(metaInner);
  inner.appendChild(meta);

  inner.appendChild(el('h3', { class: 'gh-card-title' }, post.title));

  if (post.excerpt) {
    inner.appendChild(el('p', null, post.excerpt));
  }

  content.appendChild(inner);
  link.appendChild(content);
  article.appendChild(link);

  // Remove button
  const removeBtn = el('button', {
    class: 'readlist-remove',
    'aria-label': 'Retirer de la liste'
  });
  removeBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  removeBtn.appendChild(document.createTextNode('Retirer'));

  removeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    removeFromReadlist(slug);
    article.remove();
    if (container.querySelectorAll('.readlist-card').length === 0) {
      showEmpty(container, 'Ta liste de lecture est vide.');
    }
  });

  article.appendChild(removeBtn);
  return article;
}

function showEmpty(container, message) {
  container.textContent = '';
  const box = el('div', { class: 'readlist-empty' }, el('p', null, message));
  if (getMemberKey()) box.appendChild(el('a', { class: 'btn btn-outline', href: '/breves/' }, 'Parcourir les brèves'));
  container.appendChild(box);
  const actions = document.querySelector('.gh-readlist-actions');
  if (actions) actions.hidden = true;                 // nothing to export
}

// ── Bookmark button on post pages ──
function initBookmarkButton() {
  const btn = document.getElementById('readlist-btn');
  if (!btn) return;

  if (!getMemberKey()) {
    btn.style.display = 'none';
    return;
  }

  const slug = btn.dataset.slug;
  updateButtonState(btn, slug);

  btn.addEventListener('click', () => {
    if (isInReadlist(slug)) {
      removeFromReadlist(slug);
      track('readlist_remove', { item_id: slug });
    } else {
      track('readlist_add', { item_id: slug });
      addToReadlist({
        slug,
        title: btn.dataset.title,
        url: btn.dataset.url,
        excerpt: btn.dataset.excerpt,
        feature_image: btn.dataset.image,
        authors: btn.dataset.authors,
        date: btn.dataset.date
      });
    }
    updateButtonState(btn, slug);
    dismissTooltip();
  });

  initTooltip();
}

function updateButtonState(btn, slug) {
  const saved = isInReadlist(slug);
  btn.classList.toggle('readlist-saved', saved);
  const label = btn.querySelector('.readlist-label');
  if (label) {
    label.textContent = saved ? 'Retirer de ma liste' : 'Lire plus tard';
  }
}

// ── Render reading list page ──
function initReadlistPage() {
  const container = document.getElementById('readlist-container');
  if (!container) return;

  if (!getMemberKey()) {
    showEmpty(container, 'Connecte-toi pour retrouver ta liste de lecture.');
    return;
  }

  const list = getReadlist();
  const entries = Object.entries(list).sort((a, b) => b[1].added_at - a[1].added_at);

  if (entries.length === 0) {
    showEmpty(container, 'Ta liste de lecture est vide. Le bouton \u00ab\u00a0Lire plus tard\u00a0\u00bb, sur chaque article, la remplit.');
    return;
  }

  container.textContent = '';
  const actions = document.querySelector('.gh-readlist-actions');
  if (actions) actions.hidden = false;
  for (const [slug, post] of entries) {
    container.appendChild(buildCard(slug, post, container));
  }
}

// ── Onboarding tooltip (shown once, fixed position) ──
function positionTooltip() {
  var btn = document.getElementById('readlist-btn');
  var tooltip = document.getElementById('readlist-tooltip');
  if (!btn || !tooltip) return;

  var rect = btn.getBoundingClientRect();
  var tooltipW = tooltip.offsetWidth;

  // Position below the button, aligned to its right edge
  tooltip.style.top = (rect.bottom + 10) + 'px';
  tooltip.style.left = Math.max(8, rect.right - tooltipW) + 'px';

  // Position arrow to point at button center
  var arrow = tooltip.querySelector('.readlist-tooltip-arrow');
  if (arrow) {
    var btnCenter = rect.left + rect.width / 2;
    var tooltipLeft = Math.max(8, rect.right - tooltipW);
    arrow.style.left = Math.max(12, btnCenter - tooltipLeft - 6) + 'px';
    arrow.style.right = 'auto';
  }
}

function initTooltip() {
  var tooltip = document.getElementById('readlist-tooltip');
  var btn = document.getElementById('readlist-btn');
  if (!tooltip || !btn) return;

  if (localStorage.getItem('readlist-tooltip-seen')) return;

  setTimeout(function() {
    positionTooltip();
    tooltip.classList.add('readlist-tooltip-visible');
  }, 1500);

  // Reposition on scroll/resize
  window.addEventListener('scroll', positionTooltip, { passive: true });
  window.addEventListener('resize', positionTooltip, { passive: true });

  var closeBtn = tooltip.querySelector('.readlist-tooltip-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      dismissTooltip();
    });
  }
}

function dismissTooltip() {
  var tooltip = document.getElementById('readlist-tooltip');
  if (tooltip) {
    tooltip.classList.remove('readlist-tooltip-visible');
  }
  window.removeEventListener('scroll', positionTooltip);
  window.removeEventListener('resize', positionTooltip);
  localStorage.setItem('readlist-tooltip-seen', '1');
}

export default function readlist() {
  initBookmarkButton();
  initReadlistPage();
  // the local list shows at once; once the other devices' list is in, redraw if it changed anything
  syncReadlist().then((changed) => {
    if (!changed) return;
    initReadlistPage();
    const btn = document.getElementById('readlist-btn');
    if (btn) updateButtonState(btn, btn.dataset.slug);
  }).catch(() => {});
}
