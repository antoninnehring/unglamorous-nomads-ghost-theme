import track from './track';
// ── Send to e-reader (EPUB generation, client-side) ──
import { zipSync, strToU8 } from 'fflate';

var KINDLE_KEY = 'ereader-kindle-email';

// ── EPUB skeleton files ──

function containerXml() {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
    '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>' +
    '</container>';
}

function contentOpf(meta, chapters) {
  var items = meta.cover ? '<item id="cover-img" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>' +
    '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>' : '';
  var spine = meta.cover ? '<itemref idref="cover" linear="no"/>' : '';
  for (var i = 0; i < chapters.length; i++) {
    var id = 'ch' + (i + 1);
    items += '<item id="' + id + '" href="' + id + '.xhtml" media-type="application/xhtml+xml"/>';
    spine += '<itemref idref="' + id + '"/>';
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    '<dc:identifier id="uid">urn:unglamorous:' + (meta.slug || Date.now()) + '</dc:identifier>' +
    '<dc:title>' + escXml(meta.title) + '</dc:title>' +
    '<dc:creator>' + escXml(meta.author) + '</dc:creator>' +
    '<dc:language>fr</dc:language>' +
    '<meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z/, 'Z') + '</meta>' +
    (meta.cover ? '<meta name="cover" content="cover-img"/>' : '') +           // Kindle reads this one
    '</metadata>' +
    '<manifest>' +
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
    '<item id="css" href="style.css" media-type="text/css"/>' +
    items +
    '</manifest>' +
    '<spine>' + spine + '</spine>' +
    '</package>';
}

function navXhtml(meta, chapters) {
  var lis = '';
  for (var i = 0; i < chapters.length; i++) {
    lis += '<li><a href="ch' + (i + 1) + '.xhtml">' + escXml(chapters[i].title) + '</a></li>';
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE html>' +
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="fr">' +
    '<head><meta charset="UTF-8"/><title>' + escXml(meta.title) + '</title></head>' +
    '<body><nav epub:type="toc"><h1>Sommaire</h1><ol>' + lis + '</ol></nav></body></html>';
}

function chapterXhtml(chapter) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE html>' +
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="fr">' +
    '<head><meta charset="UTF-8"/><title>' + escXml(chapter.title) + '</title>' +
    '<link rel="stylesheet" href="style.css"/></head>' +
    '<body class="ch"><h1>' + escXml(chapter.title) + '</h1>' + chapter.html + '</body></html>';
}

function coverXhtml(meta) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE html>' +
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="fr">' +
    '<head><meta charset="UTF-8"/><title>' + escXml(meta.title) + '</title>' +
    '<style>body{margin:0;padding:0;text-align:center}img{height:100%;max-width:100%}</style></head>' +
    '<body epub:type="cover"><img src="cover.jpg" alt="' + escXml(meta.title) + '"/></body></html>';
}

function epubCss() {
  return 'body { font-family: Georgia, serif; line-height: 1.6; margin: 1em; }\n' +
    'h1 { font-size: 1.4em; margin-bottom: 0.5em; }\n' +
    'h2 { font-size: 1.2em; margin-top: 1.2em; }\n' +
    'p { margin: 0.6em 0; text-align: justify; }\n' +
    'blockquote { margin: 1em 2em; font-style: italic; }\n' +
    'a { color: inherit; text-decoration: underline; }\n' +
    '.ch img, .ch figure, .ch picture, .ch video, .ch iframe, .ch .kg-card { display: none; }\n';
}

// ── HTML cleanup ──

function cleanHtml(html) {
  var div = document.createElement('div');
  div.innerHTML = html;

  var selectors = 'script, style, iframe, video, audio, picture, img, figure, ' +
    '.gh-sharing, .gh-mid-cta, .gh-post-upgrade-cta, .readlist-btn, .ereader-btn, .share-card, .sb-rail, ' +
    '.nl-cta, .contribute-line, .contrib-cta, template, ' +
    '.kg-image-card, .kg-gallery-card, .kg-video-card, .kg-audio-card, .kg-embed-card, ' +
    '.kg-bookmark-card';
  div.querySelectorAll(selectors).forEach(function(el) { el.remove(); });

  div.querySelectorAll('*').forEach(function(el) {
    var attrs = Array.from(el.attributes);
    for (var i = 0; i < attrs.length; i++) {
      var name = attrs[i].name;
      if (name !== 'href' && name !== 'id') {
        el.removeAttribute(name);
      }
    }
  });

  // XHTML, not HTML: an EPUB is XML, which knows no &nbsp; and wants every tag closed (18/10/2026: the books
  // opened on « Entity 'nbsp' not defined »). The XML serializer writes the characters themselves and closes <br/>.
  var xs = new XMLSerializer();
  var cleaned = Array.from(div.childNodes).map(function(n) { return xs.serializeToString(n); }).join('');
  cleaned = cleaned.replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '');
  cleaned = cleaned.replace(/<p>\s*<\/p>/gi, '');

  return cleaned;
}

// ── Fetch a saved story for the reading-list export ──
// The story's own page, fetched like the browser would (with the member's session cookie), so a
// member gets exactly what they can read on the site — the Content API only ever returns public text.
function fetchPost(slug) {
  return fetch(window.location.origin + '/' + slug + '/', { credentials: 'same-origin' })
    .then(function(r) { return r.ok ? r.text() : null; })
    .then(function(html) {
      if (!html) return null;                                        // a removed post is skipped, not fatal
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var content = doc.querySelector('.gh-content');
      if (!content || doc.querySelector('.pw')) return null;         // locked for this reader: nothing to export
      var h1 = doc.querySelector('h1');
      return { title: h1 ? h1.textContent.trim() : slug, html: content.innerHTML };
    });
}

// ── Cover ──
// Drawn in the browser, 1200×1800: the story's photo printed in rough dots (halftone, below; a reading list: the home
// hero), darker towards the bottom; the site's wordmark small, then the title, centred at the bottom (the designer, 18/10/2026).
function loadImage(src) {
  return new Promise(function(resolve) {
    if (!src) { resolve(null); return; }
    var im = new Image();
    im.onload = function() { resolve(im); };
    im.onerror = function() { resolve(null); };
    im.src = src;
  });
}

function wrapLines(ctx, text, maxW) {
  var words = text.split(/\s+/), lines = [], cur = '';
  words.forEach(function(w) {
    var t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  });
  if (cur) lines.push(cur);
  return lines;
}

// the site's wordmark (assets/images/logo-centered.svg, drawn in ink), recoloured to the paper colour
async function paperWordmark(w) {
  var im = await loadImage('/assets/images/logo-centered.svg');
  if (!im) return null;
  var h = Math.round(w * (im.naturalHeight || 490) / (im.naturalWidth || 919));
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var ctx = c.getContext('2d');
  ctx.drawImage(im, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#F5F0EB'; ctx.fillRect(0, 0, w, h);
  return c;
}

// The photo printed for the cover, the site's way but rougher (a cover is seen small, on grey e-ink): paper, a 45°
// grid of round dots in the photo's own colour, bigger where it is darker. cell = dot pitch in cover pixels.
function halftone(ctx, im, W, H, cell) {
  var src = document.createElement('canvas'); src.width = W; src.height = H;
  var sx = src.getContext('2d');
  var s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
  var w = im.naturalWidth * s, h = im.naturalHeight * s;
  sx.drawImage(im, (W - w) / 2, (H - h) * 0.4, w, h);
  // averaged first, by halving three times (each step blends its neighbours): read point by point, a photo that is
  // already printed in fine dots gave a woven moiré
  var D = 8, cur = src;
  for (var f = 2; f <= D; f *= 2) {
    var nx = document.createElement('canvas'); nx.width = Math.ceil(W / f); nx.height = Math.ceil(H / f);
    var nc = nx.getContext('2d'); nc.imageSmoothingQuality = 'high';
    nc.drawImage(cur, 0, 0, nx.width, nx.height); cur = nx;
  }
  var SW = cur.width, SH = cur.height;
  var px = cur.getContext('2d').getImageData(0, 0, SW, SH).data;
  ctx.fillStyle = '#F5F0EB'; ctx.fillRect(0, 0, W, H);
  var c = Math.SQRT1_2, n = Math.ceil((W + H) / cell) + 2;
  for (var i = -n; i <= n; i++) {
    for (var j = -n; j <= n; j++) {
      var a = (i + 0.5) * cell, b = (j + 0.5) * cell;
      var x = a * c - b * c, y = a * c + b * c;            // the grid turned 45°
      if (x < -cell || y < -cell || x > W + cell || y > H + cell) continue;
      var k = ((Math.min(SH - 1, Math.max(0, y / D | 0)) * SW) + Math.min(SW - 1, Math.max(0, x / D | 0))) * 4;
      var r = px[k], g = px[k + 1], bl = px[k + 2];
      var t = 1 - (0.299 * r + 0.587 * g + 0.114 * bl) / 255;          // darkness
      var rad = cell * 0.78 * Math.sqrt(Math.max(t, 0.04));
      ctx.fillStyle = 'rgb(' + (r * 0.8 | 0) + ',' + (g * 0.8 | 0) + ',' + (bl * 0.8 | 0) + ')';
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
    }
  }
}

async function makeCover(title, src) {
  try {
    var W = 1200, H = 1800, M = 96;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#2B070B'; ctx.fillRect(0, 0, W, H);
    var srcs = [].concat(src).filter(Boolean), im = null;            // the first that loads
    for (var k = 0; k < srcs.length && !im; k++) im = await loadImage(srcs[k]);
    if (im) halftone(ctx, im, W, H, 12);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(26,4,6,0.1)'); g.addColorStop(0.45, 'rgba(26,4,6,0.2)');
    g.addColorStop(0.7, 'rgba(26,4,6,0.6)'); g.addColorStop(1, 'rgba(26,4,6,0.92)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (document.fonts && document.fonts.ready)                   // the fonts, but never wait on them for long
      await Promise.race([document.fonts.ready, new Promise(function(r) { setTimeout(r, 1500); })]);
    // bottom centre: the title, centred; the wordmark, small, above it
    ctx.fillStyle = '#F5F0EB'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var size = 110, lines;
    for (; size >= 60; size -= 6) {
      ctx.font = '800 ' + size + 'px "Plus Jakarta Sans", sans-serif';
      lines = wrapLines(ctx, title, W - 2 * M);
      if (lines.length <= 5) break;
    }
    var lh = size * 1.06, y = H - M - (lines.length - 1) * lh;
    var titleTop = y - size * 0.78;
    lines.forEach(function(l) { ctx.fillText(l, W / 2, y); y += lh; });
    var wm = await paperWordmark(220);
    if (wm) ctx.drawImage(wm, (W - wm.width) / 2, titleTop - 64 - wm.height);
    var blob = await new Promise(function(r) { c.toBlob(r, 'image/jpeg', 0.85); });
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch (e) { return null; }                                  // no cover is better than no book
}

// ── Build EPUB blob ──

function buildEpub(meta, chapters) {
  var files = {};

  files['mimetype'] = [strToU8('application/epub+zip'), { level: 0 }];
  files['META-INF/container.xml'] = strToU8(containerXml());
  files['OEBPS/content.opf'] = strToU8(contentOpf(meta, chapters));
  files['OEBPS/nav.xhtml'] = strToU8(navXhtml(meta, chapters));
  files['OEBPS/style.css'] = strToU8(epubCss());
  if (meta.cover) {
    files['OEBPS/cover.jpg'] = [meta.cover, { level: 0 }];
    files['OEBPS/cover.xhtml'] = strToU8(coverXhtml(meta));
  }

  for (var i = 0; i < chapters.length; i++) {
    files['OEBPS/ch' + (i + 1) + '.xhtml'] = strToU8(chapterXhtml(chapters[i]));
  }

  var zipped = zipSync(files);
  return new Blob([zipped], { type: 'application/epub+zip' });
}

// ── Trigger download ──

function triggerDownload(blob, filename) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
}

// ── Sanitize filename ──

function sanitizeFilename(str) {
  return str.toLowerCase()
    .replace(/[àâä]/g, 'a').replace(/[éèêë]/g, 'e')
    .replace(/[îï]/g, 'i').replace(/[ôö]/g, 'o').replace(/[ùûü]/g, 'u')
    .replace(/[ç]/g, 'c').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function escXml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Kindle email ──

function getKindleEmail() {
  return localStorage.getItem(KINDLE_KEY) || '';
}

function setKindleEmail(email) {
  localStorage.setItem(KINDLE_KEY, email);
}

// ── Dropdown menu ──

// The menu lives on the page itself, placed under the button when it opens: inside the article's byline row (a
// scrolling box) it turned the row into a frame with scroll bars (18/10/2026). It closes on scroll and resize.
function createDropdown(btn, onDownload, onKindle) {
  var menu = document.createElement('div');
  menu.className = 'ereader-dropdown';

  var dlBtn = document.createElement('button');
  dlBtn.className = 'ereader-dropdown-item';
  dlBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> T\u00e9l\u00e9charger EPUB';
  dlBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    menu.classList.remove('ereader-dropdown-open');
    onDownload();
  });

  var kindleBtn = document.createElement('button');
  kindleBtn.className = 'ereader-dropdown-item';
  var kindleEmail = getKindleEmail();
  kindleBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg> Envoyer sur Kindle';
  kindleBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    menu.classList.remove('ereader-dropdown-open');
    onKindle();
  });

  menu.appendChild(dlBtn);
  menu.appendChild(kindleBtn);
  document.body.appendChild(menu);

  function close() { menu.classList.remove('ereader-dropdown-open'); }
  btn.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
    if (menu.classList.contains('ereader-dropdown-open')) { close(); return; }
    var r = btn.getBoundingClientRect();
    menu.classList.add('ereader-dropdown-open');
    var left = Math.min(r.left, window.innerWidth - menu.offsetWidth - 8);
    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = (r.bottom + 4) + 'px';
  });

  document.addEventListener('click', close);
  window.addEventListener('scroll', close, { passive: true });
  window.addEventListener('resize', close);

  return menu;
}

// ── Set button loading state ──

function setLoading(btn, loading) {
  btn.classList.toggle('ereader-loading', loading);
  btn.disabled = loading;
  var label = btn.querySelector('.ereader-label');
  if (label) {
    label.dataset.original = label.dataset.original || label.textContent;
    label.textContent = loading ? 'Export en cours\u2026' : label.dataset.original;
  }
}

// ── Generate EPUB for single post ──

async function generateSingleEpub(btn) {
  var slug = btn.dataset.slug;
  if (!slug) return null;

  setLoading(btn, true);
  try {
    var contentEl = document.querySelector('.gh-content');
    var html, title;

    if (contentEl) {
      html = cleanHtml(contentEl.innerHTML);
      title = (document.querySelector('.gh-title') || {}).textContent || slug;
    } else {
      var post = await fetchPost(slug);
      html = cleanHtml(post.html);
      title = post.title;
    }

    // the biggest baked print of the hero (the one a computer loads, preloaded in post.hbs), whatever this screen picked
    var big = document.querySelector('link[rel="preload"][href*="/size/w2400/"]');
    var shown = document.querySelector('.gh-post-hero-image img');
    var author = (document.querySelector('.gh-article-author-name, [rel="author"]') || {}).textContent;
    var meta = { title: title.trim(), author: (author || 'Unglamorous Nomads').trim(), slug: slug,
                 cover: await makeCover(title.trim(), [big && big.href, shown && shown.currentSrc]) };
    var blob = buildEpub(meta, [{ title: title, html: html }]);
    return { blob: blob, filename: sanitizeFilename(title) + '.epub', title: title };
  } catch (e) {
    console.error('EPUB generation failed:', e);
    alert('La g\u00e9n\u00e9ration de l\u2019EPUB a \u00e9chou\u00e9. R\u00e9essaie dans un instant\u00a0?');
    return null;
  } finally {
    setLoading(btn, false);
  }
}

// ── Generate EPUB for reading list ──

async function generateReadlistEpub(btn) {
  var uuid = document.body.dataset.member;
  if (!uuid) return null;

  var key = 'readlist-' + uuid;
  var list;
  try {
    list = JSON.parse(localStorage.getItem(key)) || {};
  } catch (e) {
    return null;
  }

  var slugs = Object.keys(list);
  if (slugs.length === 0) {
    alert('Ta liste de lecture est vide.');
    return null;
  }

  setLoading(btn, true);
  try {
    var posts = await Promise.all(slugs.map(function(slug) { return fetchPost(slug); }));
    var chapters = posts
      .filter(Boolean)
      .map(function(post) {
        return { title: post.title, html: cleanHtml(post.html) };
      });

    if (chapters.length === 0) {
      alert('Impossible de r\u00e9cup\u00e9rer les articles.');
      return null;
    }

    var title = 'Ma liste de lecture';
    var meta = { title: title, author: 'Unglamorous Nomads', slug: 'liste-de-lecture',
                 cover: await makeCover(title, '/assets/images/back-print.avif') };
    var blob = buildEpub(meta, chapters);
    return { blob: blob, filename: 'liste-de-lecture.epub', title: title };
  } catch (e) {
    console.error('EPUB generation failed:', e);
    alert('La g\u00e9n\u00e9ration de l\u2019EPUB a \u00e9chou\u00e9. R\u00e9essaie dans un instant\u00a0?');
    return null;
  } finally {
    setLoading(btn, false);
  }
}

// ── Kindle send flow ──
// The EPUB goes to the notifications service (/notifications/api/kindle, a companion tool outside this repo), which mails it
// to the Kindle address by email. Amazon only takes it from an approved sender: KINDLE_FROM,
// once, in the reader's Amazon settings. If the service can't send, the file is downloaded instead.
var KINDLE_FROM = 'noreply@unglamorousnomads.com';
var KINDLE_RE = /^[a-z0-9._%+-]{1,64}@(free\.)?kindle\.(com|cn)$/i;

function blobToBase64(blob) {
  return new Promise(function(resolve, reject) {
    var r = new FileReader();
    r.onload = function() { resolve(String(r.result).split(',')[1] || ''); };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

async function postToKindle(result, to) {
  var token = await fetch('/members/api/session', { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.text() : ''; });
  if (!token) return 401;
  var res = await fetch('/notifications/api/kindle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ to: to, title: result.title, filename: result.filename, epub: await blobToBase64(result.blob) })
  });
  return res.status;
}

var kindleDialog;
function getKindleDialog() {
  if (kindleDialog) return kindleDialog;
  var d = document.createElement('dialog');
  d.className = 'kindle-dialog';
  d.innerHTML =
    '<form method="dialog" class="kindle-form" novalidate>' +
      '<h2 class="kindle-title">Envoyer sur Kindle</h2>' +
      '<label class="kindle-label" for="kindle-to">Adresse Kindle</label>' +
      '<input class="kindle-input" id="kindle-to" type="email" inputmode="email" autocomplete="off" spellcheck="false" placeholder="nom@kindle.com" required>' +
      '<p class="kindle-hint">Tu la trouves sur Amazon, dans <a href="https://www.amazon.fr/hz/mycd/myx#/home/settings/pdoc" target="_blank" rel="noopener">Contenu et appareils › Préférences › Documents personnels</a>. Une seule fois, au même endroit : ajoute <strong>' + KINDLE_FROM + '</strong> à tes adresses approuvées.</p>' +
      '<p class="kindle-status" role="status" aria-live="polite"></p>' +
      '<div class="kindle-actions">' +
        '<button type="button" class="btn btn-outline kindle-cancel">Annuler</button>' +
        '<button type="submit" class="btn btn-secondary kindle-send">Envoyer</button>' +
      '</div>' +
    '</form>';
  document.body.appendChild(d);
  d.querySelector('.kindle-cancel').addEventListener('click', function() { d.close(); });
  d.addEventListener('click', function(e) { if (e.target === d) d.close(); });   // a click on the backdrop
  kindleDialog = d;
  return d;
}

function sendToKindle(result) {
  if (!result) return;
  var d = getKindleDialog();
  var form = d.querySelector('form'), input = d.querySelector('.kindle-input');
  var status = d.querySelector('.kindle-status'), send = d.querySelector('.kindle-send');
  input.value = getKindleEmail();
  status.textContent = ''; status.className = 'kindle-status';
  send.disabled = false; send.textContent = 'Envoyer';
  function say(text, kind) { status.textContent = text; status.className = 'kindle-status' + (kind ? ' is-' + kind : ''); }

  form.onsubmit = async function(e) {
    e.preventDefault();
    var to = input.value.trim();
    if (!KINDLE_RE.test(to)) { say('Une adresse Kindle se termine par @kindle.com.', 'error'); input.focus(); return; }
    setKindleEmail(to);
    send.disabled = true; send.textContent = 'Envoi…'; say('');
    var code;
    try { code = await postToKindle(result, to); } catch (err) { code = 0; }
    if (code === 200) {
      track('kindle_send', { file: result.filename });
      send.textContent = 'Envoyé';
      say('Envoyé. Sur ta Kindle dans quelques minutes.', 'ok');
      setTimeout(function() { if (d.open) d.close(); }, 2600);
      return;
    }
    send.disabled = false; send.textContent = 'Envoyer';
    if (code === 400) { say('Cette adresse n’a pas la forme d’une adresse Kindle.', 'error'); return; }
    if (code === 429) { say('Limite du jour atteinte : réessaie demain.', 'error'); return; }
    // the service could not send: the file comes down instead, to mail by hand
    track('kindle_fallback', { code: String(code) });
    triggerDownload(result.blob, result.filename);
    say('L’envoi n’a pas abouti. Le fichier est téléchargé : envoie-le par email à ' + to + ', objet « convert ».', 'error');
  };

  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  input.focus();
}

// ── Init ──

function initPostButton() {
  var btn = document.getElementById('ereader-btn');
  if (!btn) return;

  if (!document.body.dataset.member) {
    btn.style.display = 'none';
    return;
  }

  createDropdown(
    btn,
    async function() {
      var result = await generateSingleEpub(btn);
      if (result) triggerDownload(result.blob, result.filename);
    },
    async function() {
      var result = await generateSingleEpub(btn);
      if (result) sendToKindle(result);
    }
  );
}

function initReadlistButton() {
  var btn = document.getElementById('ereader-readlist-btn');
  if (!btn) return;

  createDropdown(
    btn,
    async function() {
      var result = await generateReadlistEpub(btn);
      if (result) triggerDownload(result.blob, result.filename);
    },
    async function() {
      var result = await generateReadlistEpub(btn);
      if (result) sendToKindle(result);
    }
  );
}

export default function ereader() {
  initPostButton();
  initReadlistButton();
}
