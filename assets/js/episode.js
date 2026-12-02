// An audio episode's page (partials/episode.hbs): the player, and the brève it reads behind it.
// The audio comes from the episode's own audio card (in a <template>, so Ghost's grey card never shows).
// The brève is found from the slug (<brève>-podcast, <brève>-podcast-extrait, with Ghost's -2 strays):
// its page gives the faint hero photo, the real title and the link « Lire l'histoire ».
import { markRead } from './readMarks';

var SPEEDS = [1, 1.25, 1.5, 2, 0.75];

function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  var m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + (r < 10 ? '0' : '') + r;
}

function briefSlug(slug) {
  return slug.replace(/(-\d+)?-podcast(-extrait)?(-\d+)?$/, '');
}

// the brève's page: hero photo (the srcset the template printed), title, address
function borrowBrief(box, slug) {
  var base = briefSlug(slug);
  if (!base || base === slug) return;
  fetch('/' + base + '/', { credentials: 'same-origin' }).then(function(r) { return r.ok ? r.text() : null; }).then(function(html) {
    if (!html) return;
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var img = doc.querySelector('.gh-post-hero-image img');
    var source = doc.querySelector('.gh-post-hero-image source[type="image/avif"]');
    if (img) {
      var bg = box.querySelector('.ep-bg');
      var pic = document.createElement('picture');
      if (source) {
        var s = document.createElement('source');
        s.type = 'image/avif'; s.srcset = source.getAttribute('srcset'); s.sizes = '100vw';
        pic.appendChild(s);
      }
      var i = document.createElement('img');
      i.alt = ''; i.decoding = 'async'; i.sizes = '100vw';
      if (img.getAttribute('srcset')) i.srcset = img.getAttribute('srcset');
      i.src = img.getAttribute('src');
      i.addEventListener('load', function() { bg.classList.add('is-in'); }, { once: true });
      pic.appendChild(i);
      bg.appendChild(pic);
    }
    var title = doc.querySelector('.gh-title, h1');
    if (title && title.textContent.trim()) box.querySelector('.ep-title').textContent = title.textContent.trim();
    var read = box.querySelector('.ep-read');
    read.href = '/' + base + '/';
    read.hidden = false;
  }).catch(function() {});
}

export default function episode() {
  var box = document.querySelector('[data-episode]');
  if (!box) return;
  var slug = box.dataset.slug || '';
  borrowBrief(box, slug);

  // no access: offer the free extract (the full reading's slug + -extrait)
  var ext = box.querySelector('.ep-extrait-link');
  if (ext && /-podcast$/.test(slug)) { ext.href = '/' + slug + '-extrait/'; ext.hidden = false; }

  var tpl = box.querySelector('.ep-src');
  var el = tpl && tpl.content.querySelector('audio[src], audio source[src]');
  if (!el) {
    // no audio for this reader (locked episode): the player still shows, so ⏮ ⏭ work; the rest is off
    box.classList.add('is-locked');
    box.querySelectorAll('.ep-play, .ep-skip, .ep-speed').forEach(function(b) { b.disabled = true; });
    box.querySelector('.ep-play').setAttribute('aria-label', 'Épisode réservé');
    var tr = box.querySelector('.ep-track');
    tr.setAttribute('aria-disabled', 'true');
    tr.removeAttribute('tabindex');
    return;
  }
  var stored = parseFloat((tpl.content.querySelector('.kg-audio-duration') || {}).textContent);

  var audio = new Audio();
  audio.preload = 'none';                              // nothing loads before a press
  audio.src = el.getAttribute('src');
  var player = box.querySelector('.ep-player');
  var btn = box.querySelector('.ep-play');
  var track = box.querySelector('.ep-track');
  var fill = box.querySelector('.ep-fill');
  var knob = box.querySelector('.ep-knob');
  var now = box.querySelector('.ep-now');
  var left = box.querySelector('.ep-left');
  var speed = box.querySelector('.ep-speed');
  var full = !box.hasAttribute('data-extrait');
  var pending = null;
  function length() { return isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (isFinite(stored) && stored > 0 ? stored : 0); }

  function paint() {
    var L = length();
    var t = pending !== null ? pending * L : audio.currentTime;
    var p = L ? Math.min(1, t / L) : 0;
    fill.style.transform = 'scaleX(' + p + ')';
    knob.style.left = (p * 100) + '%';
    now.textContent = fmt(t);
    left.textContent = L ? '−' + fmt(L - t) : '';
    track.setAttribute('aria-valuenow', Math.round(p * 100));
    track.setAttribute('aria-valuetext', fmt(t) + ' sur ' + fmt(L));
  }
  function play() { var pr = audio.play(); if (pr && pr.catch) pr.catch(function() {}); }
  function skip(d) {
    if (!audio.duration) { audio.addEventListener('loadedmetadata', function() { skip(d); }, { once: true }); play(); return; }
    audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + d));
    paint();
  }

  audio.addEventListener('loadedmetadata', function() {
    if (pending !== null) { audio.currentTime = pending * audio.duration; pending = null; }
    paint();
  });
  audio.addEventListener('timeupdate', function() {
    paint();
    if (full && audio.duration && audio.currentTime / audio.duration >= 0.85) markRead(briefSlug(slug));
  });
  audio.addEventListener('play', function() { box.classList.add('is-playing'); btn.setAttribute('aria-label', 'Pause'); });
  audio.addEventListener('pause', function() { box.classList.remove('is-playing'); btn.setAttribute('aria-label', 'Écouter'); });
  audio.addEventListener('ended', function() { box.classList.remove('is-playing'); });

  btn.addEventListener('click', function() { if (audio.paused) play(); else audio.pause(); });
  box.querySelectorAll('.ep-skip').forEach(function(b) { b.addEventListener('click', function() { skip(+b.dataset.skip); }); });
  var si = 0;
  speed.addEventListener('click', function() {
    si = (si + 1) % SPEEDS.length;
    audio.playbackRate = SPEEDS[si];
    speed.textContent = String(SPEEDS[si]).replace('.', ',') + '×';
  });

  function seek(x) {
    var r = track.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, (x - r.left) / r.width));
    if (audio.duration) audio.currentTime = p * audio.duration; else pending = p;
    paint();
  }
  var dragging = false;
  track.addEventListener('pointerdown', function(e) { dragging = true; track.setPointerCapture(e.pointerId); box.classList.add('is-seeking'); seek(e.clientX); });
  track.addEventListener('pointermove', function(e) { if (dragging) seek(e.clientX); });
  track.addEventListener('pointerup', function() { dragging = false; box.classList.remove('is-seeking'); });
  document.addEventListener('keydown', function(e) {
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    if (e.key === ' ' && e.target === document.body) { btn.click(); e.preventDefault(); }
    if (e.target !== track && e.target !== document.body) return;
    if (e.key === 'ArrowRight') { skip(10); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { skip(-10); e.preventDefault(); }
  });

  // lock screen / headphones controls
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: box.querySelector('.ep-title').textContent,
      artist: (box.querySelector('.ep-by') || {}).textContent || '',
      album: 'The Unglamorous Nomads'
    });
    navigator.mediaSession.setActionHandler('play', play);
    navigator.mediaSession.setActionHandler('pause', function() { audio.pause(); });
    navigator.mediaSession.setActionHandler('seekbackward', function() { skip(-15); });
    navigator.mediaSession.setActionHandler('seekforward', function() { skip(30); });
  }

  paint();
}
